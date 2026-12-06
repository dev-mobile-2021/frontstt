import { useState } from "react";
import { Search, Pencil, RotateCcw, Check, X, Loader2 } from "lucide-react";
import { fmtNum } from "../utils/formatters";

const fmt = (n) => (n == null ? "—" : fmtNum(Math.round(n)));

const SOURCES = {
  base:     { label: "Barème général", cls: "bg-line-100 text-ink-500" },
  chantier: { label: "Chantier", cls: "bg-blue-50 text-blue-700" },
  contrat:  { label: "Contrat",  cls: "bg-violet-50 text-violet-700" },
};

function SourceBadge({ source, level }) {
  const eff = level === "contrat" && source !== "contrat" ? "chantier" : source;
  const s = SOURCES[eff] ?? SOURCES.base;
  return <span className={`inline-block text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded ${s.cls}`}>{s.label}</span>;
}

export default function BaremePrixTable({
  rows = [], level = "contrat", canValidate = false, disabled = false,
  onSave, onReset, onValider, busyId = null,
  selected = [], onSelectChange,
}) {
  const [search, setSearch] = useState("");
  const [onlyEcarts, setOnlyEcarts] = useState(false);
  const [editing, setEditing] = useState(null);
  const [value, setValue] = useState("");
  const [dateEffet, setDateEffet] = useState("");

  const isEcart = (r) => r.source === level || r.prix_propose != null;

  const visibles = rows.filter((r) => {
    if (onlyEcarts && !isEcart(r)) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return r.designation?.toLowerCase().includes(q) || r.code?.toLowerCase().includes(q);
  });

  function startEdit(r) {
    setEditing(r.bareme_id);
    setValue(String(r.prix_propose ?? r.prix_effectif ?? ""));
    setDateEffet(r.date_effet ?? "");
  }

  async function commit(r) {
    const prix = parseFloat(value);
    if (isNaN(prix) || prix < 0) return;
    await onSave(r, prix, dateEffet || null);
    setEditing(null);
  }

  const ecarts = rows.filter(isEcart).length;
  const attente = rows.filter((r) => r.statut_prix === "en_attente").length;
  const heritage = level === "contrat" ? "du chantier" : "de la base";

  // cases à cocher : seulement les lignes en attente
  const lignesEnAttente = visibles.filter(r => r.statut_prix === "en_attente");
  const allSelected = lignesEnAttente.length > 0 && lignesEnAttente.every(r => selected.includes(r.contrat_bareme_id));

  function toggleRow(r) {
    if (!onSelectChange) return;
    const id = r.contrat_bareme_id;
    onSelectChange(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function toggleAll() {
    if (!onSelectChange) return;
    const ids = lignesEnAttente.map(r => r.contrat_bareme_id);
    if (allSelected) {
      onSelectChange(prev => prev.filter(x => !ids.includes(x)));
    } else {
      onSelectChange(prev => [...new Set([...prev, ...ids])]);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un article (code ou désignation)…"
            className="w-full pl-8 pr-3 py-2 border border-line-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-600/30 focus:border-green-600" />
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-ink-500 cursor-pointer">
          <input type="checkbox" checked={onlyEcarts} onChange={(e) => setOnlyEcarts(e.target.checked)} />
          Écarts seulement
        </label>
        <span className="text-xs text-ink-400">
          {rows.length} article{rows.length > 1 ? "s" : ""} · {ecarts} écart{ecarts > 1 ? "s" : ""}
          {attente > 0 && <span className="text-amber-600 font-medium"> · {attente} en attente de validation</span>}
        </span>
      </div>

      <div className="border border-line-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm min-w-[780px]">
          <thead>
            <tr className="bg-surface-50 border-b border-line-200 text-xs uppercase tracking-wide text-ink-500">
              {canValidate && (
                <th className="px-3 py-3 w-8">
                  {lignesEnAttente.length > 0 && (
                    <input type="checkbox" checked={allSelected} onChange={toggleAll}
                      title="Tout sélectionner / désélectionner"
                      className="accent-green-600 cursor-pointer" />
                  )}
                </th>
              )}
              <th className="text-left px-4 py-3">Article</th>
              <th className="text-left px-3 py-3">Unité</th>
              {level === "chantier" && <th className="text-right px-3 py-3">Prix de base</th>}
              <th className="text-right px-3 py-3">Prix appliqué</th>
              <th className="text-left px-3 py-3">Statut</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-100">
            {visibles.length === 0 && (
              <tr><td colSpan={canValidate ? 8 : 7} className="px-4 py-10 text-center text-ink-400 text-sm">
                {rows.length === 0 ? "Aucun article dans le barème général. Le DACC doit d'abord l'alimenter (Paramétrage → Barème général)." : "Aucun article ne correspond."}
              </td></tr>
            )}
            {visibles.map((r) => {
              const ecart = isEcart(r);
              const enAttente = r.statut_prix === "en_attente";
              const isEditing = editing === r.bareme_id;
              const busy = busyId === r.bareme_id;
              const isSelected = selected.includes(r.contrat_bareme_id);
              return (
                <tr key={r.bareme_id} className={isSelected ? "bg-amber-50" : ecart ? "bg-amber-50/30" : "hover:bg-surface-50"}>
                  {canValidate && (
                    <td className="px-3 py-3">
                      {enAttente && (
                        <input type="checkbox" checked={isSelected} onChange={() => toggleRow(r)}
                          className="accent-green-600 cursor-pointer" />
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink-900">{r.designation}</p>
                    <p className="text-xs font-mono text-ink-400">{r.code}</p>
                  </td>
                  <td className="px-3 py-3 text-ink-500">{r.unite ?? "—"}</td>
                  {level === "chantier" && <td className="px-3 py-3 text-right font-mono text-ink-500">{fmt(r.prix_base)}</td>}
                  <td className="px-3 py-3 text-right">
                    {isEditing ? (
                      <div className="inline-flex items-center gap-2 whitespace-nowrap">
                        <input type="number" min="0" step="any" value={value} autoFocus
                          onChange={(e) => setValue(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") commit(r); if (e.key === "Escape") setEditing(null); }}
                          placeholder="Prix"
                          className="h-8 w-24 rounded-md border border-line-200 px-2 text-right text-sm tabular-nums focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                        <input type="date" value={dateEffet} onChange={(e) => setDateEffet(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") commit(r); if (e.key === "Escape") setEditing(null); }}
                          title="Date d'effet (optionnel)"
                          className="h-8 w-32 rounded-md border border-line-200 px-2 text-xs focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                        <button onClick={() => commit(r)} title="Enregistrer (Entrée)"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-green-600 text-white transition-colors hover:bg-green-700">
                          <Check size={14} />
                        </button>
                        <button onClick={() => setEditing(null)} title="Annuler (Échap)"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-line-200 text-ink-500 transition-colors hover:border-ink-300 hover:bg-surface-50 hover:text-ink-900">
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className={`font-mono font-semibold tabular-nums ${ecart ? "text-green-700" : "text-ink-900"}`}>{fmt(r.prix_effectif)}</span>
                        {enAttente && r.prix_propose != null && (
                          <p className="mt-0.5 text-xs text-amber-600">Proposé : {fmt(r.prix_propose)}</p>
                        )}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {enAttente ? (
                      <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-medium">En attente validation</span>
                    ) : ecart ? (
                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">Écart validé</span>
                    ) : (
                      <span className="text-xs text-ink-400">Hérité {heritage}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {busy && <Loader2 size={14} className="animate-spin text-ink-400" />}
                      {enAttente && canValidate && (
                        <button onClick={() => onValider(r)} disabled={busy}
                          className="text-xs font-medium text-green-600 border border-green-600/40 px-2 py-1 rounded-lg hover:bg-green-50">Valider</button>
                      )}
                      {!disabled && !isEditing && (
                        <button onClick={() => startEdit(r)} title="Modifier le prix" disabled={busy}
                          className="p-1.5 rounded-lg border border-line-200 text-ink-500 hover:text-green-600 hover:bg-surface-50"><Pencil size={13} /></button>
                      )}
                      {!disabled && ecart && !isEditing && (
                        <button onClick={() => onReset(r)} title={`Rétablir le prix hérité ${heritage}`} disabled={busy}
                          className="p-1.5 rounded-lg border border-line-200 text-ink-500 hover:text-red-600 hover:bg-red-50"><RotateCcw size={13} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
