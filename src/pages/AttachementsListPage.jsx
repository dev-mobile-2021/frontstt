import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Plus, Paperclip, Search, Trash2, AlertTriangle } from "lucide-react";
import { useAttachements } from "../hooks/useAttachements";
import { useToast } from "../context/ToastContext";
import { fmtNum } from "../utils/formatters";

const num = (v) => fmtNum(Math.round(v || 0));

const fmtPeriode = (debut, fin) => {
  const fmt = d => d ? new Date(String(d).slice(0,10) + "T00:00").toLocaleDateString("fr-FR", { month:"long", year:"numeric" }) : null;
  const d = fmt(debut); const f = fmt(fin);
  return d === f ? (d ?? "—") : `${d ?? "—"} → ${f ?? "—"}`;
};

const STATUT_COLORS = {
  "Validé":                "bg-green-100 text-green-700",
  "En rapprochement":      "bg-orange-100 text-orange-700",
  "Soumis au DACC":        "bg-purple-100 text-purple-700",
  "Soumis à l'Asst DACC": "bg-indigo-100 text-indigo-700",
  "Soumis au DT":          "bg-blue-100 text-blue-700",
  "En cours":              "bg-yellow-100 text-yellow-700",
  "Rejeté":                "bg-red-100 text-red-700",
  "Ouvert":                "bg-line-100 text-ink-500",
};

const STATUT_ORDER = ["Soumis au DACC", "Soumis à l'Asst DACC", "Soumis au DT", "En rapprochement", "En cours", "Validé", "Rejeté", "Ouvert"];

export default function AttachementsListPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { attachements, deleteAttachement } = useAttachements();
  const [search, setSearch] = useState("");
  const [filtrStatut, setFiltrStatut] = useState("Tous");
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete(id) {
    setDeleting(true);
    try {
      await deleteAttachement(id);
      addToast("Attachement supprimé.", "success");
      setConfirmDelete(null);
    } catch (e) {
      addToast(e?.response?.data?.message ?? "Erreur lors de la suppression.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = attachements
    .filter(a => {
      const q = search.toLowerCase();
      const matchText = !q || a.code.toLowerCase().includes(q) || (a.contratId ?? "").toLowerCase().includes(q) || (a.periodeDebut ?? "").includes(q);
      const matchStatut = filtrStatut === "Tous" || a.statut === filtrStatut;
      return matchText && matchStatut;
    })
    .sort((a, b) => {
      const sa = STATUT_ORDER.indexOf(a.statut);
      const sb = STATUT_ORDER.indexOf(b.statut);
      if (sa !== sb) return sa - sb;
      return (b.periodeDebut ?? "").localeCompare(a.periodeDebut ?? "");
    });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink-900">Dossiers d'attachement</h1>
        </div>
        <Link to="/attachements/nouveau" className="flex items-center gap-2 bg-green-600 text-white px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-green-700 transition-colors">
          <Plus size={15} /> Nouvel attachement
        </Link>
      </div>

      {/* Filtres */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un dossier, contrat…" className="w-full pl-9 pr-4 py-2 border border-line-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-200" />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {["Tous", ...STATUT_ORDER].map(s => (
            <button key={s} onClick={() => setFiltrStatut(s)} className={`text-xs px-3 py-1.5 rounded-full border font-medium transition-colors ${filtrStatut === s ? "bg-green-600 text-white border-green-600" : "border-line-200 text-ink-500 hover:bg-surface-50"}`}>{s}</button>
          ))}
        </div>
      </div>

      {/* Liste */}
      {filtered.length === 0 ? (
        <div className="text-center py-24 text-ink-400">
          <Paperclip size={40} className="mx-auto mb-3 opacity-30" />
          <p>Aucun dossier trouvé</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-line-200 overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-surface-50 border-b border-line-200">
                <th className="text-left px-5 py-3 font-semibold text-ink-500">Code</th>
                <th className="text-left px-4 py-3 font-semibold text-ink-500">Chantier</th>
                <th className="text-left px-4 py-3 font-semibold text-ink-500">Contrat</th>
                <th className="text-left px-4 py-3 font-semibold text-ink-500">STT</th>
                <th className="text-left px-4 py-3 font-semibold text-ink-500">Période</th>
                <th className="text-center px-3 py-3 font-semibold text-ink-500">Statut</th>
                <th className="text-right px-5 py-3 font-semibold text-ink-500">Montant final</th>
                <th className="w-12 px-3 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-100">
              {filtered.map(a => {
                const isPending = ["Ouvert","En cours","Soumis à l'Asst DACC","Soumis au DT","En rapprochement","Soumis au DACC"].includes(a.statut);
                return (
                  <tr key={a.id} onClick={() => navigate(`/attachements/${a.id}`)} className={`cursor-pointer hover:bg-surface-50 even:bg-surface-50/40 group transition-colors ${isPending ? "bg-amber-50/40" : ""}`}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        {isPending && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 flex-shrink-0" />}
                        <span className="font-semibold text-ink-900">{a.code}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-ink-900 font-medium text-xs">{a.chantierCode ?? "—"}</span>
                      {a.chantierDesignation && <p className="text-[10px] text-ink-400 truncate max-w-[140px]">{a.chantierDesignation}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-ink-500 font-mono text-xs">{a.contratCode ?? "—"}</td>
                    <td className="px-4 py-3.5 text-ink-500 text-xs max-w-[160px] truncate">{a.sttNom ?? "—"}</td>
                    <td className="px-4 py-3.5 text-ink-500 text-xs">{fmtPeriode(a.periodeDebut, a.periodeFin)}</td>
                    <td className="px-3 py-3.5 text-center">
                      <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${STATUT_COLORS[a.statut] || "bg-line-100 text-ink-500"}`}>{a.statut}</span>
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums font-semibold text-green-600">
                      {a.montantFinal != null ? `${num(a.montantFinal)} FCFA` : <span className="text-ink-400 font-normal">—</span>}
                    </td>
                    <td className="px-3 py-3.5 text-center">
                      <button
                        onClick={(e) => { e.stopPropagation(); setConfirmDelete(a); }}
                        title="Supprimer l'attachement"
                        className="text-ink-400 transition-colors hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" onClick={() => !deleting && setConfirmDelete(null)}>
          <div className="w-full max-w-md rounded-lg border border-line-200 bg-white shadow-popover" onClick={e => e.stopPropagation()}>
            <div className="flex items-start gap-3 border-b border-line-200 px-5 py-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <h3 className="text-sm font-semibold text-ink-900">Supprimer l'attachement</h3>
                <p className="mt-1 text-[13px] text-ink-700">
                  Cette action est irréversible. L'attachement <strong>{confirmDelete.code}</strong> sera définitivement supprimé. Confirmer ?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3">
              <button onClick={() => setConfirmDelete(null)} disabled={deleting} className="h-8 rounded-md border border-line-200 px-3 text-[13px] font-medium text-ink-700 hover:bg-surface-50 disabled:opacity-40">Annuler</button>
              <button onClick={() => handleDelete(confirmDelete.id)} disabled={deleting} className="h-8 rounded-md bg-red-600 px-3 text-[13px] font-medium text-white hover:bg-red-700 disabled:opacity-40">
                {deleting ? "Suppression…" : "Supprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
