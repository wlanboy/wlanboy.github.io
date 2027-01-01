// Theme wie auf der Startseite: Auswahl liegt in localStorage, Vorgabe ist dunkel.
const applyTheme = () =>
  document.body.classList.toggle("light", localStorage.getItem("theme") === "light");

document.getElementById("toggleTheme").addEventListener("click", () => {
  localStorage.setItem("theme", localStorage.getItem("theme") === "light" ? "dark" : "light");
  applyTheme();
});

applyTheme();
