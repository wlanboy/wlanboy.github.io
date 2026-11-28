"""Erzeugt aus openapi.yml (OpenAPI 3.0) eine Swagger-2.0-Fassung für Redoc 1.

Redoc 1.x kennt nur Swagger 2.0. Der Konverter deckt genau die Konstrukte ab, die
openapi.yml verwendet, und ist kein allgemeiner OpenAPI-3-nach-2-Konverter.

Aufruf aus dem Repo-Root:
    uv run xrepo/swagger2.py
"""

import json
from pathlib import Path
from urllib.parse import urlparse

import yaml

HERE = Path(__file__).parent
SOURCE = HERE / "openapi.yml"
TARGET = HERE / "openapi-swagger2.json"

REF_PREFIXES = {
    "#/components/schemas/": "#/definitions/",
    "#/components/parameters/": "#/parameters/",
    "#/components/responses/": "#/responses/",
}

HTTP_METHODS = {"get", "put", "post", "delete", "options", "head", "patch"}


def convert_refs_and_nullable(node):
    """$ref-Pfade umschreiben und nullable durch x-nullable ersetzen, rekursiv."""
    if isinstance(node, list):
        return [convert_refs_and_nullable(item) for item in node]
    if not isinstance(node, dict):
        return node
    result = {}
    for key, value in node.items():
        if key == "$ref" and isinstance(value, str):
            for old, new in REF_PREFIXES.items():
                if value.startswith(old):
                    value = new + value[len(old) :]
            result[key] = value
        elif key == "nullable":
            result["x-nullable"] = value
        elif key == "deprecated":
            result["x-deprecated"] = value
        elif key == "oneOf":
            # Swagger 2.0 kennt kein oneOf. Die Varianten bleiben als x-oneOf erhalten.
            variants = convert_refs_and_nullable(value)
            names = [
                v["$ref"].rsplit("/", 1)[-1]
                for v in variants
                if isinstance(v, dict) and "$ref" in v
            ]
            result["type"] = "object"
            result["description"] = "Eines von: " + ", ".join(names)
            result["x-oneOf"] = variants
        else:
            result[key] = convert_refs_and_nullable(value)
    return result


def convert_parameter(param):
    """Nicht-Body-Parameter: Inhalt von schema direkt in den Parameter ziehen."""
    if "$ref" in param:
        return convert_refs_and_nullable(param)
    result = {k: v for k, v in param.items() if k not in ("schema", "example")}
    result.update(param.get("schema", {}))
    if "example" in param:
        result["x-example"] = param["example"]
    return convert_refs_and_nullable(result)


def convert_request_body(body, consumes):
    media_type, content = next(iter(body["content"].items()))
    consumes.extend(body["content"].keys())
    param = {
        "name": "body",
        "in": "body",
        "required": body.get("required", False),
        "schema": convert_refs_and_nullable(content.get("schema", {})),
    }
    if "description" in body:
        param["description"] = body["description"]
    if "examples" in content:
        param["x-examples"] = {media_type: content["examples"]}
    return param


def convert_header(header, header_components):
    """Header-Objekt nach Swagger 2.0, $ref auf components/headers wird aufgelöst."""
    if "$ref" in header:
        header = header_components[header["$ref"].rsplit("/", 1)[-1]]
    return {
        **({"description": header["description"]} if "description" in header else {}),
        **header.get("schema", {}),
        **({"x-example": header["example"]} if "example" in header else {}),
    }


def convert_response(response, produces, header_components):
    if "$ref" in response:
        return convert_refs_and_nullable(response)
    result = {"description": response.get("description", "")}
    content = response.get("content")
    if content:
        produces.extend(content.keys())
        media_type, media = next(iter(content.items()))
        schema = media.get("schema", {})
        result["schema"] = convert_refs_and_nullable(schema)
        if "example" in media:
            result["examples"] = {media_type: media["example"]}
    headers = response.get("headers")
    if headers:
        result["headers"] = {
            name: convert_header(h, header_components) for name, h in headers.items()
        }
    return result


def convert_operation(op, header_components):
    result = {
        k: v
        for k, v in op.items()
        if k not in ("parameters", "requestBody", "responses")
    }
    consumes, produces = [], []
    params = [convert_parameter(p) for p in op.get("parameters", [])]
    if "requestBody" in op:
        params.append(convert_request_body(op["requestBody"], consumes))
    if params:
        result["parameters"] = params
    result["responses"] = {
        code: convert_response(resp, produces, header_components)
        for code, resp in op["responses"].items()
    }
    if consumes:
        result["consumes"] = list(dict.fromkeys(consumes))
    if produces:
        result["produces"] = list(dict.fromkeys(produces))
    return result


def convert_security_schemes(schemes):
    result = {}
    for name, scheme in schemes.items():
        if scheme.get("type") == "http" and scheme.get("scheme") == "bearer":
            result[name] = {
                "type": "apiKey",
                "in": "header",
                "name": "Authorization",
                "description": scheme.get("description", "")
                + "\nWert des Headers: `Bearer <Token>`.",
            }
        else:
            result[name] = scheme
    return result


def convert(spec):
    server = urlparse(spec["servers"][0]["url"])
    components = spec.get("components", {})
    header_components = components.get("headers", {})
    result = {
        "swagger": "2.0",
        "info": spec["info"],
        "host": server.netloc,
        "basePath": server.path or "/",
        "schemes": [server.scheme],
        "tags": spec.get("tags", []),
        "securityDefinitions": convert_security_schemes(
            components.get("securitySchemes", {})
        ),
        "security": spec.get("security", []),
        "paths": {
            path: {
                method: convert_operation(op, header_components)
                if method in HTTP_METHODS
                else op
                for method, op in item.items()
            }
            for path, item in spec["paths"].items()
        },
        "parameters": {
            name: convert_parameter(p)
            for name, p in components.get("parameters", {}).items()
        },
        "responses": {
            name: convert_response(r, [], header_components)
            for name, r in components.get("responses", {}).items()
        },
        "definitions": convert_refs_and_nullable(components.get("schemas", {})),
    }
    return result


def main():
    spec = yaml.safe_load(SOURCE.read_text(encoding="utf-8"))
    swagger = convert(spec)
    TARGET.write_text(
        json.dumps(swagger, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(
        f"{TARGET.name} geschrieben: {len(swagger['paths'])} Pfade, "
        f"{len(swagger['definitions'])} Definitionen"
    )


if __name__ == "__main__":
    main()
