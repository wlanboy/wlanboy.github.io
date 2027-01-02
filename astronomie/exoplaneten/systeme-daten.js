// Erzeugt von exoplaneten/systeme_holen.py aus dem NASA Exoplanet Archive (Tabelle pscomppars), abgefragt am 02.01.2027.
// https://exoplanetarchive.ipac.caltech.edu/ · Nicht von Hand bearbeiten.
// masseGrenze 1: Die Masse ist nur eine Obergrenze (Archivspalte pl_bmasselim).
// Abweichend vom Archiv: Massen von HD 10180 (Lovis et al. 2011) und Einstrahlung von TOI-178 (null, rechnet
// physik.js aus). Gründe stehen im Skript unter KORREKTUREN.
// Einheiten: periode Tage, a AE, omega und neigung Grad, transit/periastron JD, radius/masse Erde bzw. Sonne,
// teq Kelvin, einstrahlung Erde = 1, logL log10(L/L☉), alter Mrd. Jahre, entfernung Parsec.
export const SYSTEM_DATEN = {
  "TRAPPIST-1": {
    stern: {"spektraltyp":"M8.0 V","teff":2566.0,"radius":0.1192,"masse":0.0898,"logL":-3.25727,"alter":7.6,"entfernung":12.42988881},
    planeten: [
      {"name":"TRAPPIST-1 b","buchstabe":"b","periode":1.510826,"a":0.01154,"e":0.00622,"omega":336.86,"neigung":89.728,"transit":2457322.514193,"periastron":null,"radius":1.116,"masse":1.374,"masseArt":"Mass","teq":397.6,"einstrahlung":4.153,"transitiert":1,"entdeckt":2016,"methode":"Transit"},
      {"name":"TRAPPIST-1 c","buchstabe":"c","periode":2.421937,"a":0.0158,"e":0.00654,"omega":282.45,"neigung":89.778,"transit":2457282.8113871,"periastron":null,"radius":1.097,"masse":1.308,"masseArt":"Mass","teq":339.7,"einstrahlung":2.214,"transitiert":1,"entdeckt":2016,"methode":"Transit"},
      {"name":"TRAPPIST-1 d","buchstabe":"d","periode":4.049219,"a":0.02227,"e":0.00837,"omega":-8.73,"neigung":89.896,"transit":2457670.1463014,"periastron":null,"radius":0.788,"masse":0.388,"masseArt":"Mass","teq":286.2,"einstrahlung":1.115,"transitiert":1,"entdeckt":2016,"methode":"Transit"},
      {"name":"TRAPPIST-1 e","buchstabe":"e","periode":6.101013,"a":0.02925,"e":0.0051,"omega":108.37,"neigung":89.793,"transit":2457660.3676621,"periastron":null,"radius":0.92,"masse":0.692,"masseArt":"Mass","teq":249.7,"einstrahlung":0.646,"transitiert":1,"entdeckt":2017,"methode":"Transit"},
      {"name":"TRAPPIST-1 f","buchstabe":"f","periode":9.20754,"a":0.03849,"e":0.01007,"omega":368.81,"neigung":89.74,"transit":2457671.3737299,"periastron":null,"radius":1.045,"masse":1.039,"masseArt":"Mass","teq":217.7,"einstrahlung":0.373,"transitiert":1,"entdeckt":2017,"methode":"Transit"},
      {"name":"TRAPPIST-1 g","buchstabe":"g","periode":12.352446,"a":0.04683,"e":0.00208,"omega":191.34,"neigung":89.742,"transit":2457665.3628439,"periastron":null,"radius":1.129,"masse":1.321,"masseArt":"Mass","teq":197.3,"einstrahlung":0.252,"transitiert":1,"entdeckt":2017,"methode":"Transit"},
      {"name":"TRAPPIST-1 h","buchstabe":"h","periode":18.772866,"a":0.06189,"e":0.00567,"omega":338.92,"neigung":89.805,"transit":2457662.5741486,"periastron":null,"radius":0.755,"masse":0.326,"masseArt":"Mass","teq":171.7,"einstrahlung":0.144,"transitiert":1,"entdeckt":2017,"methode":"Transit"},
    ],
  },
  "KOI-351": {
    stern: {"spektraltyp":null,"teff":6031.13,"radius":1.185,"masse":1.242,"logL":0.26853,"alter":0.53,"entfernung":848.254},
    planeten: [
      {"name":"KOI-351 b","buchstabe":"b","periode":7.008151,"a":0.074,"e":0.0,"omega":null,"neigung":89.4,"transit":2454970.6906,"periastron":null,"radius":1.31,"masse":2.27,"masseArt":"M-R relationship","teq":1062.0,"einstrahlung":316.442,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"KOI-351 c","buchstabe":"c","periode":8.719375,"a":0.089,"e":0.0,"omega":null,"neigung":89.68,"transit":2454972.5687,"periastron":null,"radius":1.19,"masse":1.81,"masseArt":"M-R relationship","teq":987.0,"einstrahlung":236.315,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"Kepler-90 i","buchstabe":"i","periode":14.44912,"a":0.1201380843,"e":0.0,"omega":null,"neigung":89.2,"transit":2455644.3488,"periastron":null,"radius":1.32,"masse":2.3,"masseArt":"M-R relationship","teq":709.0,"einstrahlung":128.579,"transitiert":1,"entdeckt":2017,"methode":"Transit"},
      {"name":"KOI-351 d","buchstabe":"d","periode":59.73667,"a":0.32,"e":0.0,"omega":null,"neigung":89.71,"transit":2454991.9656,"periastron":null,"radius":2.87,"masse":8.6,"masseArt":"M-R relationship","teq":520.0,"einstrahlung":18.168,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"KOI-351 e","buchstabe":"e","periode":91.93913,"a":0.42,"e":0.0,"omega":null,"neigung":89.79,"transit":2454967.3127,"periastron":null,"radius":2.66,"masse":7.56,"masseArt":"M-R relationship","teq":450.0,"einstrahlung":10.228,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"KOI-351 f","buchstabe":"f","periode":124.9144,"a":0.48,"e":0.0,"omega":null,"neigung":89.77,"transit":2455087.704,"periastron":null,"radius":2.88,"masse":8.65,"masseArt":"M-R relationship","teq":407.0,"einstrahlung":6.796,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"KOI-351 g","buchstabe":"g","periode":210.73514,"a":0.71704,"e":0.0292,"omega":114.6,"neigung":89.92,"transit":2454979.97608,"periastron":null,"radius":7.718,"masse":15.0,"masseArt":"Mass","teq":342.0,"einstrahlung":3.387,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"KOI-351 h","buchstabe":"h","periode":331.60296,"a":0.97062,"e":0.0276,"omega":119.0,"neigung":89.927,"transit":2454973.50056,"periastron":null,"radius":11.252,"masse":203.0,"masseArt":"Mass","teq":294.0,"einstrahlung":1.849,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
    ],
  },
  "55 Cnc": {
    stern: {"spektraltyp":"G8 V","teff":5198.0,"radius":0.98,"masse":1.015,"logL":-0.19695,"alter":10.0,"entfernung":12.5855},
    planeten: [
      {"name":"55 Cnc e","buchstabe":"e","periode":0.7365474,"a":0.01544,"e":0.05,"omega":86.0,"neigung":83.59,"transit":2457063.2096,"periastron":2447578.2159,"radius":1.875,"masse":7.99,"masseArt":"Mass","teq":1958.0,"einstrahlung":2657.8322,"transitiert":1,"entdeckt":2004,"methode":"Radial Velocity"},
      {"name":"55 Cnc b","buchstabe":"b","periode":14.651552,"a":0.118,"e":0.0029,"omega":23.0,"neigung":89.73,"transit":2455495.595,"periastron":2453021.08,"radius":13.9,"masse":263.9785,"masseArt":"Mass","teq":700.0,"einstrahlung":45.6336,"transitiert":0,"entdeckt":1996,"methode":"Radial Velocity"},
      {"name":"55 Cnc c","buchstabe":"c","periode":44.3936,"a":0.247,"e":0.088,"omega":31.0,"neigung":89.73,"transit":2455491.23,"periastron":2453028.63,"radius":8.51,"masse":54.4738,"masseArt":"Mass","teq":499.27,"einstrahlung":10.4149,"transitiert":0,"entdeckt":2004,"methode":"Radial Velocity"},
      {"name":"55 Cnc f","buchstabe":"f","periode":260.58,"a":0.802,"e":0.063,"omega":100.0,"neigung":89.73,"transit":2455236.4,"periastron":2447488.0,"radius":7.59,"masse":44.812,"masseArt":"Mass","teq":277.07,"einstrahlung":0.9879,"transitiert":0,"entdeckt":2007,"methode":"Radial Velocity"},
      {"name":"55 Cnc d","buchstabe":"d","periode":4799.0,"a":5.6,"e":0.0913,"omega":-90.0,"neigung":89.73,"transit":2451517.8,"periastron":2452837.69,"radius":13.0,"masse":1232.493,"masseArt":"Mass","teq":104.85,"einstrahlung":0.0203,"transitiert":0,"entdeckt":2002,"methode":"Radial Velocity"},
    ],
  },
  "Proxima Cen": {
    stern: {"spektraltyp":"M5.5 V","teff":2900.0,"radius":0.141,"masse":0.1221,"logL":-2.82102,"alter":null,"entfernung":1.30119},
    planeten: [
      {"name":"Proxima Cen d","buchstabe":"d","periode":5.12338,"a":0.02881,"e":0.0,"omega":4.0,"neigung":null,"transit":null,"periastron":2460557.55,"radius":0.692,"masse":0.26,"masseArt":"Msini","teq":282.0,"einstrahlung":1.814,"transitiert":0,"entdeckt":2025,"methode":"Radial Velocity"},
      {"name":"Proxima Cen b","buchstabe":"b","periode":11.18465,"a":0.04848,"e":0.0,"omega":3.3,"neigung":null,"transit":2457897.9,"periastron":2460548.59,"radius":1.02,"masse":1.055,"masseArt":"Msini","teq":218.0,"einstrahlung":0.641,"transitiert":0,"entdeckt":2016,"methode":"Radial Velocity"},
    ],
  },
  "Kepler-186": {
    stern: {"spektraltyp":"M1","teff":3755.0,"radius":0.523,"masse":0.544,"logL":-1.26,"alter":4.0,"entfernung":177.594},
    planeten: [
      {"name":"Kepler-186 b","buchstabe":"b","periode":3.8867907,"a":0.0343,"e":0.0,"omega":null,"neigung":89.6,"transit":2454966.3304,"periastron":null,"radius":1.07,"masse":1.24,"masseArt":"M-R relationship","teq":571.0,"einstrahlung":37.372,"transitiert":1,"entdeckt":2014,"methode":"Transit"},
      {"name":"Kepler-186 c","buchstabe":"c","periode":7.267302,"a":0.0451,"e":0.0,"omega":null,"neigung":89.9,"transit":2455007.3142,"periastron":null,"radius":1.25,"masse":2.1,"masseArt":"M-R relationship","teq":464.0,"einstrahlung":13.98,"transitiert":1,"entdeckt":2014,"methode":"Transit"},
      {"name":"Kepler-186 d","buchstabe":"d","periode":13.342996,"a":0.0781,"e":0.0,"omega":null,"neigung":89.1,"transit":2455009.9045,"periastron":null,"radius":1.4,"masse":2.54,"masseArt":"M-R relationship","teq":379.0,"einstrahlung":7.204,"transitiert":1,"entdeckt":2014,"methode":"Transit"},
      {"name":"Kepler-186 e","buchstabe":"e","periode":22.407704,"a":0.11,"e":0.0,"omega":null,"neigung":89.84,"transit":2454986.8006,"periastron":null,"radius":1.27,"masse":2.15,"masseArt":"M-R relationship","teq":319.0,"einstrahlung":3.608,"transitiert":1,"entdeckt":2014,"methode":"Transit"},
      {"name":"Kepler-186 f","buchstabe":"f","periode":129.9441,"a":0.432,"e":0.04,"omega":null,"neigung":89.96,"transit":2455789.494,"periastron":null,"radius":1.17,"masse":1.71,"masseArt":"M-R relationship","teq":177.0,"einstrahlung":0.3,"transitiert":1,"entdeckt":2014,"methode":"Transit"},
    ],
  },
  "Kepler-62": {
    stern: {"spektraltyp":"K2 V","teff":4925.0,"radius":0.64,"masse":0.69,"logL":-0.678,"alter":7.0,"entfernung":300.874},
    planeten: [
      {"name":"Kepler-62 b","buchstabe":"b","periode":5.714932,"a":0.0553,"e":0.0,"omega":null,"neigung":89.2,"transit":2455003.9189,"periastron":null,"radius":1.31,"masse":9.0,"masseArt":"Mass","masseGrenze":1,"teq":750.0,"einstrahlung":80.326,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"Kepler-62 c","buchstabe":"c","periode":12.4417,"a":0.0929,"e":0.0,"omega":null,"neigung":89.7,"transit":2454967.651,"periastron":null,"radius":0.54,"masse":4.0,"masseArt":"Mass","masseGrenze":1,"teq":578.0,"einstrahlung":28.489,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"Kepler-62 d","buchstabe":"d","periode":18.16406,"a":0.12,"e":0.0,"omega":null,"neigung":89.7,"transit":2455013.8117,"periastron":null,"radius":1.95,"masse":14.0,"masseArt":"Mass","masseGrenze":1,"teq":510.0,"einstrahlung":17.21,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"Kepler-62 e","buchstabe":"e","periode":122.3874,"a":0.427,"e":0.0,"omega":null,"neigung":89.98,"transit":2454983.404,"periastron":null,"radius":1.61,"masse":36.0,"masseArt":"Mass","masseGrenze":1,"teq":270.0,"einstrahlung":1.352,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
      {"name":"Kepler-62 f","buchstabe":"f","periode":267.291,"a":0.718,"e":0.0,"omega":null,"neigung":89.9,"transit":2455422.71,"periastron":null,"radius":1.41,"masse":35.0,"masseArt":"Mass","masseGrenze":1,"teq":208.0,"einstrahlung":0.5,"transitiert":1,"entdeckt":2013,"methode":"Transit"},
    ],
  },
  "TOI-700": {
    stern: {"spektraltyp":"M2.5 V","teff":3459.0,"radius":0.4104,"masse":0.417,"logL":-1.63264,"alter":1.5,"entfernung":31.1265},
    planeten: [
      {"name":"TOI-700 b","buchstabe":"b","periode":9.97722,"a":0.0678,"e":0.032,"omega":-75.0,"neigung":89.63,"transit":2458880.0994,"periastron":null,"radius":0.963,"masse":0.849,"masseArt":"M-R relationship","teq":417.0,"einstrahlung":4.98,"transitiert":1,"entdeckt":2020,"methode":"Transit"},
      {"name":"TOI-700 c","buchstabe":"c","periode":16.0511039,"a":0.0931,"e":0.033,"omega":81.0,"neigung":88.942,"transit":2458821.6219,"periastron":null,"radius":2.535,"masse":6.96,"masseArt":"M-R relationship","teq":356.0,"einstrahlung":2.64,"transitiert":1,"entdeckt":2020,"methode":"Transit"},
      {"name":"TOI-700 e","buchstabe":"e","periode":27.810124,"a":0.1336,"e":0.059,"omega":70.0,"neigung":89.89,"transit":2460772.46343,"periastron":null,"radius":0.919,"masse":0.718,"masseArt":"M-R relationship","teq":272.9,"einstrahlung":1.27,"transitiert":1,"entdeckt":2023,"methode":"Transit"},
      {"name":"TOI-700 d","buchstabe":"d","periode":37.423457,"a":0.1642,"e":0.042,"omega":10.0,"neigung":89.83,"transit":2460763.01612,"periastron":null,"radius":1.145,"masse":1.58,"masseArt":"M-R relationship","teq":268.8,"einstrahlung":0.85,"transitiert":1,"entdeckt":2020,"methode":"Transit"},
    ],
  },
  "Kepler-452": {
    stern: {"spektraltyp":"G2","teff":5757.0,"radius":1.11,"masse":1.037,"logL":0.08448,"alter":6.0,"entfernung":551.727},
    planeten: [
      {"name":"Kepler-452 b","buchstabe":"b","periode":384.843,"a":1.046,"e":0.0,"omega":null,"neigung":89.806,"transit":2455147.985,"periastron":null,"radius":1.63,"masse":3.29,"masseArt":"M-R relationship","teq":265.0,"einstrahlung":1.1,"transitiert":1,"entdeckt":2015,"methode":"Transit"},
    ],
  },
  "HD 10180": {
    stern: {"spektraltyp":"G1 V","teff":5911.0,"radius":1.109,"masse":1.06,"logL":0.17319,"alter":4.3,"entfernung":38.9607},
    planeten: [
      {"name":"HD 10180 c","buchstabe":"c","periode":5.75969,"a":0.06412,"e":0.073,"omega":328.0,"neigung":90.0,"transit":null,"periastron":2454001.445,"radius":null,"masse":13.1,"masseArt":"Msini","teq":1185.4,"einstrahlung":362.4092,"transitiert":0,"entdeckt":2010,"methode":"Radial Velocity"},
      {"name":"HD 10180 d","buchstabe":"d","periode":16.357,"a":0.12859,"e":0.131,"omega":325.0,"neigung":90.0,"transit":null,"periastron":2454022.119,"radius":null,"masse":11.75,"masseArt":"Msini","teq":837.06,"einstrahlung":90.1098,"transitiert":0,"entdeckt":2010,"methode":"Radial Velocity"},
      {"name":"HD 10180 e","buchstabe":"e","periode":49.748,"a":0.2699,"e":0.051,"omega":147.0,"neigung":90.0,"transit":null,"periastron":2454006.26,"radius":5.39,"masse":25.1,"masseArt":"Msini","teq":577.77,"einstrahlung":20.4541,"transitiert":0,"entdeckt":2010,"methode":"Radial Velocity"},
      {"name":"HD 10180 f","buchstabe":"f","periode":122.744,"a":0.4929,"e":0.119,"omega":327.0,"neigung":90.0,"transit":null,"periastron":2454024.67,"radius":5.24,"masse":23.9,"masseArt":"Msini","teq":427.54,"einstrahlung":6.1329,"transitiert":0,"entdeckt":2010,"methode":"Radial Velocity"},
      {"name":"HD 10180 g","buchstabe":"g","periode":604.67,"a":1.427,"e":0.263,"omega":327.0,"neigung":90.0,"transit":null,"periastron":2454002.8,"radius":null,"masse":21.4,"masseArt":"Msini","teq":251.27,"einstrahlung":0.7317,"transitiert":0,"entdeckt":2010,"methode":"Radial Velocity"},
      {"name":"HD 10180 h","buchstabe":"h","periode":2205.0,"a":3.381,"e":0.095,"omega":142.0,"neigung":90.0,"transit":null,"periastron":2453433.4,"radius":9.4,"masse":64.4,"masseArt":"Msini","teq":163.24,"einstrahlung":0.1303,"transitiert":0,"entdeckt":2010,"methode":"Radial Velocity"},
    ],
  },
  "Kepler-11": {
    stern: {"spektraltyp":null,"teff":5663.0,"radius":1.065,"masse":0.961,"logL":0.1202,"alter":8.5,"entfernung":646.346},
    planeten: [
      {"name":"Kepler-11 b","buchstabe":"b","periode":10.3039,"a":0.091,"e":0.045,"omega":71.46,"neigung":89.64,"transit":2455589.7378,"periastron":null,"radius":1.8,"masse":1.9,"masseArt":"Mass","teq":849.0,"einstrahlung":146.36,"transitiert":1,"entdeckt":2010,"methode":"Transit"},
      {"name":"Kepler-11 c","buchstabe":"c","periode":13.0241,"a":0.107,"e":0.026,"omega":96.43,"neigung":89.59,"transit":2455583.3494,"periastron":null,"radius":2.87,"masse":2.9,"masseArt":"Mass","teq":786.0,"einstrahlung":107.224,"transitiert":1,"entdeckt":2010,"methode":"Transit"},
      {"name":"Kepler-11 d","buchstabe":"d","periode":22.6845,"a":0.155,"e":0.004,"omega":102.52,"neigung":89.67,"transit":2455594.0069,"periastron":null,"radius":3.12,"masse":7.3,"masseArt":"Mass","teq":653.0,"einstrahlung":51.115,"transitiert":1,"entdeckt":2010,"methode":"Transit"},
      {"name":"Kepler-11 e","buchstabe":"e","periode":31.9996,"a":0.195,"e":0.012,"omega":204.69,"neigung":88.89,"transit":2455595.0755,"periastron":null,"radius":4.19,"masse":8.0,"masseArt":"Mass","teq":582.0,"einstrahlung":32.34,"transitiert":1,"entdeckt":2010,"methode":"Transit"},
      {"name":"Kepler-11 f","buchstabe":"f","periode":46.6888,"a":0.25,"e":0.013,"omega":8.58,"neigung":89.47,"transit":2455618.271,"periastron":null,"radius":2.49,"masse":2.0,"masseArt":"Mass","teq":513.0,"einstrahlung":19.53,"transitiert":1,"entdeckt":2010,"methode":"Transit"},
      {"name":"Kepler-11 g","buchstabe":"g","periode":118.3807,"a":0.466,"e":0.15,"omega":97.0,"neigung":89.87,"transit":2455593.8021,"periastron":null,"radius":3.33,"masse":25.0,"masseArt":"Mass","masseGrenze":1,"teq":376.0,"einstrahlung":5.65,"transitiert":1,"entdeckt":2010,"methode":"Transit"},
    ],
  },
  "TOI-178": {
    stern: {"spektraltyp":"K","teff":4316.0,"radius":0.662,"masse":0.647,"logL":-0.86646,"alter":6.0,"entfernung":62.699},
    planeten: [
      {"name":"TOI-178 b","buchstabe":"b","periode":1.9145601,"a":0.02607,"e":null,"omega":null,"neigung":88.8,"transit":2458931.1793,"periastron":null,"radius":1.2,"masse":0.96,"masseArt":"Mass","teq":1040.0,"einstrahlung":null,"transitiert":1,"entdeckt":2021,"methode":"Transit"},
      {"name":"TOI-178 c","buchstabe":"c","periode":3.238486,"a":0.037,"e":0.00032,"omega":26.0,"neigung":88.4,"transit":2458356.107512,"periastron":null,"radius":1.754,"masse":4.64,"masseArt":"Mass","teq":873.0,"einstrahlung":null,"transitiert":1,"entdeckt":2021,"methode":"Transit"},
      {"name":"TOI-178 d","buchstabe":"d","periode":6.557569,"a":0.0592,"e":0.0068,"omega":-146.3,"neigung":88.58,"transit":2458747.14623,"periastron":null,"radius":2.695,"masse":5.2,"masseArt":"Mass","teq":690.0,"einstrahlung":null,"transitiert":1,"entdeckt":2021,"methode":"Transit"},
      {"name":"TOI-178 e","buchstabe":"e","periode":9.96318,"a":0.0783,"e":0.00038,"omega":2.0,"neigung":88.71,"transit":2458751.4658,"periastron":null,"radius":2.301,"masse":3.48,"masseArt":"Mass","teq":600.0,"einstrahlung":null,"transitiert":1,"entdeckt":2021,"methode":"Transit"},
      {"name":"TOI-178 f","buchstabe":"f","periode":15.23335,"a":0.1039,"e":0.00045,"omega":87.3,"neigung":88.723,"transit":2458745.7178,"periastron":null,"radius":2.417,"masse":5.63,"masseArt":"Mass","teq":521.0,"einstrahlung":null,"transitiert":1,"entdeckt":2021,"methode":"Transit"},
      {"name":"TOI-178 g","buchstabe":"g","periode":20.71663,"a":0.1275,"e":0.00043,"omega":-44.0,"neigung":88.823,"transit":2458748.0302,"periastron":null,"radius":2.939,"masse":4.4,"masseArt":"Mass","teq":470.0,"einstrahlung":null,"transitiert":1,"entdeckt":2021,"methode":"Transit"},
    ],
  },
  "Teegarden's Star": {
    stern: {"spektraltyp":"M7.0 V","teff":3034.0,"radius":0.12,"masse":0.097,"logL":-3.14146,"alter":8.0,"entfernung":3.83078},
    planeten: [
      {"name":"Teegarden's Star b","buchstabe":"b","periode":4.90634,"a":0.0259,"e":0.03,"omega":338.0,"neigung":null,"transit":null,"periastron":2458052.3,"radius":1.05,"masse":1.16,"masseArt":"Msini","teq":277.0,"einstrahlung":1.08,"transitiert":0,"entdeckt":2019,"methode":"Radial Velocity"},
      {"name":"Teegarden's Star c","buchstabe":"c","periode":11.416,"a":0.0455,"e":0.04,"omega":301.0,"neigung":null,"transit":null,"periastron":2458053.2,"radius":1.02,"masse":1.05,"masseArt":"Msini","teq":209.0,"einstrahlung":0.35,"transitiert":0,"entdeckt":2019,"methode":"Radial Velocity"},
      {"name":"Teegarden's Star d","buchstabe":"d","periode":26.13,"a":0.0791,"e":0.07,"omega":345.0,"neigung":null,"transit":null,"periastron":null,"radius":0.954,"masse":0.82,"masseArt":"Msini","teq":159.0,"einstrahlung":0.12,"transitiert":0,"entdeckt":2024,"methode":"Radial Velocity"},
    ],
  },
};
