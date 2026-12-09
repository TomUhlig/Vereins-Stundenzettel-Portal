// Sammel-Export: Stundenzettel aller Trainer/Spieler in einer ZIP-Datei.
// Nutzt die bereits entschlüsselten Verwaltungsdaten der Adminseite
// (Ereignis "admin-state") und dieselbe PDF-Erzeugung wie das Trainerportal.
import { buildMonthPdf, JSZip } from "./pdf-export-3ccfd467.js";
import { s as sessionsFor, M as MONTHS } from "./schedule-BgcZKbDY.js";

const $ = (id) => document.getElementById(id);
let trainers = [];
let template;

function message(text, error = false) {
  $("bulk-status").textContent = text;
  $("bulk-status").classList.toggle("error", error);
  $("bulk-status").hidden = false;
}

function fileName(label) {
  return label
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "trainer";
}

function renderList() {
  const list = $("bulk-trainers");
  list.replaceChildren();
  const teams = new Set();
  for (const t of [...trainers].sort((a, b) => a.label.localeCompare(b.label, "de"))) {
    teams.add(t.coach.team);
    const label = document.createElement("label");
    label.className = "check";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = true;
    box.value = t.coach.id;
    box.dataset.team = t.coach.team;
    label.append(box, ` ${t.label} · ${t.coach.team}${t.coach.signature ? "" : " (ohne Unterschrift)"}`);
    list.append(label);
  }
  const team = $("bulk-team");
  const current = team.value;
  team.replaceChildren(new Option("Alle Mannschaften", ""));
  for (const name of [...teams].sort((a, b) => a.localeCompare(b, "de"))) team.append(new Option(name, name));
  team.value = [...teams].includes(current) ? current : "";
  applyTeam();
}

function applyTeam() {
  const team = $("bulk-team").value;
  for (const box of document.querySelectorAll("#bulk-trainers input")) box.checked = !team || box.dataset.team === team;
}

async function loadTemplate() {
  template ??= fetch("./template.pdf").then((r) => {
    if (!r.ok) throw new Error("Die Vereinsvorlage konnte nicht geladen werden.");
    return r.arrayBuffer();
  });
  return template;
}

function download(data, name) {
  const url = URL.createObjectURL(new Blob([data], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function exportAll() {
  const button = $("bulk-export");
  button.disabled = true;
  try {
    const year = Number($("bulk-year").value);
    const monthValue = $("bulk-month").value;
    const months = monthValue === "all" ? [...Array(12).keys()].map((m) => m + 1) : [Number(monthValue)];
    const ids = new Set([...document.querySelectorAll("#bulk-trainers input:checked")].map((b) => b.value));
    const selected = trainers.filter((t) => ids.has(t.coach.id));
    if (!selected.length) throw new Error("Bitte mindestens einen Trainer auswählen.");
    const options = { signed: $("bulk-signed").checked, template: await loadTemplate() };
    const zip = new JSZip();
    const skipped = [];
    let count = 0;
    for (const [i, t] of selected.entries()) {
      message(`PDFs werden erstellt … ${t.label} (${i + 1}/${selected.length})`);
      const folder = monthValue === "all" ? zip.folder(fileName(t.label)) : zip;
      for (const month of months) {
        const mm = String(month).padStart(2, "0");
        try {
          if (!sessionsFor(t.coach, year, month).length) {
            skipped.push(`${t.label} (${MONTHS[month - 1]}: keine Termine)`);
            continue;
          }
          folder.file(`${year}-${mm}_${fileName(t.label)}.pdf`, await buildMonthPdf(t.coach, year, month, options));
          count++;
        } catch (e) {
          skipped.push(`${t.label} (${MONTHS[month - 1]}: ${e.message})`);
        }
      }
    }
    if (!count) throw new Error(`Keine PDF erstellt. ${skipped.join("; ")}`);
    const period = monthValue === "all" ? `${year}` : `${year}-${String(months[0]).padStart(2, "0")}`;
    download(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }), `Stundenzettel_${period}_alle.zip`);
    message(`${count} PDF${count === 1 ? "" : "s"} erstellt.${skipped.length ? ` Übersprungen: ${skipped.join("; ")}` : ""}`);
  } catch (e) {
    message(e.message, true);
  } finally {
    button.disabled = false;
  }
}

for (let m = 0; m < 12; m++) $("bulk-month").append(new Option(MONTHS[m], String(m + 1)));
$("bulk-month").append(new Option("Ganzes Jahr (12 Monate)", "all"));
const now = new Date();
$("bulk-month").value = String(now.getMonth() + 1);
$("bulk-year").value = now.getFullYear();
$("bulk-team").addEventListener("change", applyTeam);
$("bulk-export").addEventListener("click", exportAll);
addEventListener("admin-state", (e) => {
  trainers = e.detail?.trainers ?? [];
  $("bulk-status").hidden = true;
  renderList();
});
