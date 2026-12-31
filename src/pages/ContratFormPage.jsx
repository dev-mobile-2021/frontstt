import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import ConfirmModal from "../components/ConfirmModal";
import { useParams, useNavigate, Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, ChevronRight, Save, Loader2, AlertTriangle, RefreshCw,
  Hash, FileText, Info, FilePlus, CheckCircle, Trash2, Plus, X, Paperclip,
  Upload, Download, File, Circle, Clock, CheckCircle2, XCircle, Archive,
  Pencil, ChevronDown, Lock, ShieldCheck, RotateCcw,
} from "lucide-react";
import { useContrat, useSaveContrat, useContratStatut, useContratCircuit, useSoumettreContrat, useValiderContrat, useRejeterContrat, useDeleteContrat } from "../hooks/useContrats";
import { useChantiersList } from "../hooks/useChantiers";
import { useSousTraitantsList } from "../hooks/useSousTraitants";
import { useDecomptesPaginated } from "../hooks/useDecomptes";
import { useAvenantsByContrat, useSaveAvenant, useValiderAvenant, useDeleteAvenant } from "../hooks/useAvenants";
import { useAttachements } from "../hooks/useAttachements";
import { useBonCommandesByContrat, useRechercheBonsCommandeX3, useLierBonsCommande, useDelierBonCommande } from "../hooks/useBonCommandes";
import { useEtatsCessionPaginated } from "../hooks/useEtatsCession";
import { usePiecesJointes, useUploadPieceJointe, useDeletePieceJointe } from "../hooks/usePiecesJointes";
import {
  useDqeList,
  useDqe,
  useSaveRubrique as useSaveRubriqueDqe,
  useDeleteRubrique as useDeleteRubriqueDqe,
  useSavePoste as useSavePosteDqe,
  useDeletePoste as useDeletePosteDqe,
  useSaveLigneDqe,
  useDeleteLigneDqe,
  useValiderDqe,
} from "../hooks/useDqe";
import { pieceJointeService } from "../services/pieceJointeService";
import { useToast } from "../context/ToastContext";
import { useUser } from "../context/UserContext";
import { usePeutFaire } from "../hooks/useParametres";
import PageHeader from "../components/PageHeader";
import StatusBadge from "../components/StatusBadge";
import Tabs from "../components/Tabs";
import MoneyDisplay from "../components/MoneyDisplay";
import { SkeletonCard } from "../components/Skeleton";
import { formatMontant, formatMontantCourt, formatDate, fmtNum } from "../utils/formatters";
import SearchSelect from "../components/SearchSelect";
import SousTraitantSelect from "../components/SousTraitantSelect";
import ArchiveContratDialog from "../components/ArchiveContratDialog";
import BaremePrixTable from "../components/BaremePrixTable";
import ImportBaremeDialog from "../components/ImportBaremeDialog";
import ImportDqeModal from "../components/ImportDqeModal";
import { telechargerModeleBareme } from "../utils/baremeModele";
import { baremeHierarchieService } from "../services/baremeHierarchieService";
import { useBaremeContrat, useBaremeContratActions, useRefreshBareme, useAddBaremeContrat } from "../hooks/useBaremeHierarchie";
import ArticleX3Select from "../components/ArticleX3Select";
import {
  useCircuitModules,
  useContratCircuitConfig,
  useSaveContratCircuit,
  useCopierDefautCircuit,
  useDeleteContratEtape,
} from "../hooks/useCircuit";

// ─── Workflow transitions ────────────────────────────────────────
const TRANSITIONS = {
  brouillon: [{ statut: "actif",    label: "Activer",  color: "green" }],
  actif:     [
    { statut: "suspendu", label: "Suspendre", color: "amber" },
    { statut: "resilie",  label: "Résilier",  color: "red" },
    { statut: "termine",  label: "Terminer",  color: "gray" },
  ],
  suspendu: [
    { statut: "actif",   label: "Réactiver", color: "green" },
    { statut: "resilie", label: "Résilier",  color: "red" },
  ],
  termine: [{ statut: "cloture", label: "Clôturer", color: "gray" }],
  resilie: [],
  cloture: [],
};

const BTN_COLORS = {
  green: "bg-green-600 hover:bg-green-700 text-white",
  amber: "bg-amber-500 hover:bg-amber-600 text-white",
  red:   "bg-red-500 hover:bg-red-600 text-white",
  gray:  "bg-ink-700 hover:bg-ink-900 text-white",
};

function Field({ label, children, required }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[11px] font-medium uppercase tracking-wide text-ink-500">
        {label}{required && <span className="ml-0.5 text-red-500">*</span>}
      </label>
      {children}
    </div>
  );
}

function Input({ value, onChange, type = "text", placeholder, disabled }) {
  return (
    <input
      type={type}
      value={value ?? ""}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 transition-colors duration-150 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100 disabled:cursor-not-allowed disabled:bg-line-100 disabled:text-ink-500"
    />
  );
}

function ReadonlyVal({ value, highlight }) {
  return (
    <div
      className={
        highlight
          ? "flex h-9 items-center rounded-md border border-green-200 bg-green-50 px-2.5 text-[13px] font-medium text-green-700"
          : "flex h-9 items-center rounded-md border border-line-200 bg-line-100 px-2.5 text-[13px] text-ink-700"
      }
    >
      {value || "—"}
    </div>
  );
}

function calcDuree(d1, d2) {
  if (!d1 || !d2) return null;
  const diff = Math.round((new Date(d2) - new Date(d1)) / 86400000);
  return diff > 0 ? `${diff} jours` : null;
}


// ─── Sub-tab: Décomptes ──────────────────────────────────────────
function DecomptesTab({ decomptes, contratId, isNew }) {
  if (isNew) return (
    <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour voir les décomptes.</p>
  );
  if (decomptes.length === 0) return (
    <div className="py-12 text-center">
      <p className="text-[13px] font-medium text-ink-700">Aucun décompte</p>
      <Link to={`/decomptes/nouveau?contrat_id=${contratId}`} className="mt-3 inline-block text-xs font-medium text-green-600 hover:text-green-700">
        Créer un décompte →
      </Link>
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Link to={`/decomptes/nouveau?contrat_id=${contratId}`} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-green-600 px-3 text-xs font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800">
          <Plus className="h-3 w-3" /> Nouveau décompte
        </Link>
      </div>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-line-200">
            <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Code</th>
            <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Période</th>
            <th className="pb-2 pr-3 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Net HT</th>
            <th className="pb-2 pr-3 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">TTC</th>
            <th className="pb-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Statut</th>
            <th className="pb-2"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line-100">
          {decomptes.map(d => (
            <tr key={d.id} className="transition-colors hover:bg-green-50/60">
              <td className="py-2.5 pr-3 font-mono text-xs font-medium text-ink-900">{d.code}</td>
              <td className="py-2.5 pr-3 text-xs text-ink-500">
                {d.periode_debut
                  ? new Date(d.periode_debut).toLocaleDateString("fr-FR", { month: "short", year: "numeric" })
                  : d.date_echeance ? formatDate(d.date_echeance) : "—"}
              </td>
              <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-ink-900">{formatMontantCourt(parseFloat(d.montant_ht ?? 0))}</td>
              <td className="py-2.5 pr-3 text-right tabular-nums text-ink-700">{formatMontantCourt(parseFloat(d.montant_ttc ?? 0))}</td>
              <td className="py-2.5"><StatusBadge statut={d.statut} /></td>
              <td className="py-2.5 text-right">
                <Link to={`/decomptes/${d.id}`} className="text-xs font-medium text-green-600 hover:text-green-700">Voir</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}


// ─── Sub-tab: Paramétrage financier ─────────────────────────────
function ParametrageFinancierTab({ contrat, avenants }) {
  const { addToast } = useToast();
  const saveContrat = useSaveContrat();
  const fmt = n => fmtNum(Math.round(n ?? 0));

  const montantInitial = parseFloat(contrat?.montant_initial ?? 0);
  const montantActuel  = parseFloat(contrat?.montant_actuel ?? montantInitial);
  const avenatsValides = avenants.filter(a => a.statut === "valide");
  const totalAvenants  = avenatsValides.reduce((s, a) => s + parseFloat(a.montant ?? 0), 0);

  const buildFin = (c) => ({
    taux_rg:                   c?.taux_rg ?? 5,
    taux_revision_prix:        c?.taux_revision_prix ?? 0,
    taux_avance:               c?.taux_avance ?? 5,
    taux_remboursement_avance: c?.taux_remboursement_avance ?? 6.25,
    delai_paiement:            c?.delai_paiement ?? 30,
    taux_penalite:             c?.taux_penalite ?? 0.1,
    plafond_penalite:          c?.plafond_penalite ?? 10,
    taux_tva:                  c?.taux_tva ?? 18,
    delai_execution:           c?.delai_execution ?? "",
    date_signature:            c?.date_signature ? c.date_signature.substring(0, 10) : "",
    financement:               c?.financement ?? "",
  });

  const [fin, setFin] = useState(() => buildFin(contrat));
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (contrat?.id) setFin(buildFin(contrat)); }, [contrat?.id, contrat?.updated_at]);

  const set = (k, v) => setFin(f => ({ ...f, [k]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveContrat.mutateAsync({ id: contrat.id, ...fin });
      addToast("Conditions financières enregistrées", "success");
    } catch {
      addToast("Erreur lors de l'enregistrement", "error");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100 transition-colors";
  const labelCls = "block text-[11px] font-medium uppercase tracking-wide text-ink-500";

  return (
    <div className="space-y-6">
      {/* Montants */}
      <div>
        <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Valeur contractuelle</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-line-200 bg-white p-4 shadow-xs">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-500">Montant initial HT</p>
            <p className="text-lg font-bold tabular-nums text-ink-900">{fmt(montantInitial)} FCFA</p>
          </div>
          <div className={`rounded-xl border p-4 shadow-xs ${totalAvenants !== 0 ? "border-green-200 bg-green-50" : "border-line-200 bg-white"}`}>
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-ink-500">
              Avenants validés
              {avenatsValides.length > 0 && <span className="ml-1 text-green-700">({avenatsValides.length})</span>}
            </p>
            <p className={`text-lg font-bold tabular-nums ${totalAvenants > 0 ? "text-green-700" : totalAvenants < 0 ? "text-red-600" : "text-ink-400"}`}>
              {totalAvenants >= 0 ? "+" : ""}{fmt(totalAvenants)} FCFA
            </p>
          </div>
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 shadow-xs">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-green-700">Montant HT actualisé</p>
            <p className="text-lg font-bold tabular-nums text-green-700">{fmt(montantActuel)} FCFA</p>
            <p className="mt-0.5 text-[10px] text-ink-500">Valeur contractuelle courante</p>
          </div>
        </div>
      </div>

      {/* Conditions financières éditables */}
      <div>
        <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Conditions financières</h3>
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className={labelCls}>Retenue de garantie (%)</label>
            <input type="number" step="0.01" value={fin.taux_rg} onChange={e => set("taux_rg", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>TVA (%)</label>
            <input type="number" step="0.01" value={fin.taux_tva} onChange={e => set("taux_tva", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Révision de prix (%)</label>
            <input type="number" step="0.01" min="0" value={fin.taux_revision_prix} onChange={e => set("taux_revision_prix", e.target.value)} className={inputCls} placeholder="0" />
            <p className="text-[10px] text-ink-500">Poste B décompte — calculé automatiquement sur A</p>
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Taux avance (%)</label>
            <input type="number" step="0.01" value={fin.taux_avance} onChange={e => set("taux_avance", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Remboursement avance / décompte (%)</label>
            <input type="number" step="0.01" value={fin.taux_remboursement_avance} onChange={e => set("taux_remboursement_avance", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Délai de paiement (jours)</label>
            <input type="number" step="1" value={fin.delai_paiement} onChange={e => set("delai_paiement", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Délai d'exécution (jours)</label>
            <input type="number" step="1" value={fin.delai_execution} onChange={e => set("delai_execution", e.target.value)} className={inputCls} placeholder="—" />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Pénalité de retard (%/jour)</label>
            <input type="number" step="0.001" value={fin.taux_penalite} onChange={e => set("taux_penalite", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Plafond pénalités (%)</label>
            <input type="number" step="0.01" value={fin.plafond_penalite} onChange={e => set("plafond_penalite", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Date de signature</label>
            <input type="date" value={fin.date_signature} onChange={e => set("date_signature", e.target.value)} className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className={labelCls}>Financement</label>
            <input type="text" value={fin.financement} onChange={e => set("financement", e.target.value)} className={inputCls} placeholder="ex: BCI, FCP…" />
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Enregistrer
          </button>
        </div>
      </div>

      {/* Historique avenants */}
      {avenatsValides.length > 0 && (
        <div>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Historique des avenants validés</h3>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line-200">
                <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Code</th>
                <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Objet</th>
                <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Date signature</th>
                <th className="pb-2 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-100">
              {avenatsValides.map(a => (
                <tr key={a.id} className="hover:bg-green-50/60 transition-colors">
                  <td className="py-2.5 pr-3 font-mono text-xs font-medium text-ink-900">{a.code}</td>
                  <td className="max-w-[260px] truncate py-2.5 pr-3 text-ink-700">{a.objet}</td>
                  <td className="py-2.5 pr-3 text-xs text-ink-500">{a.date_signature ? new Date(a.date_signature).toLocaleDateString("fr-FR") : "—"}</td>
                  <td className={`py-2.5 text-right font-semibold tabular-nums ${parseFloat(a.montant) >= 0 ? "text-green-700" : "text-red-600"}`}>
                    {parseFloat(a.montant) >= 0 ? "+" : ""}{fmt(parseFloat(a.montant))} FCFA
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Sub-tab: Barème du contrat ─────────────────────────────────
// Hérite du barème du chantier (lui-même hérité du barème général). Seuls les écarts sont saisis.
// Brouillon : prix vivants. Activation : prix figés (photo).
function BaremeCessionsTab({ contratId, isNew, statut }) {
  const { addToast } = useToast();
  const { data, isLoading } = useBaremeContrat(isNew ? null : contratId);
  const { setPrix, reset, valider, validerBulk } = useBaremeContratActions(contratId);
  const addMut = useAddBaremeContrat(contratId);
  const [busyId, setBusyId] = useState(null);
  const [showImport, setShowImport] = useState(false);
  const refreshBareme = useRefreshBareme();
  const { data: peutGererBareme = false } = usePeutFaire("gerer_bareme");
  const { data: peutValiderBareme = false } = usePeutFaire("valider_bareme");
  const [selected, setSelected] = useState([]); // contrat_bareme_ids en attente sélectionnés
  const [nouveau, setNouveau] = useState({ code_article: "", designation: "", unite: "", prix: "", date_effet: "" });

  if (isNew) return <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour gérer son barème.</p>;
  if (isLoading) return <p className="py-8 text-center text-[13px] text-ink-400">Chargement…</p>;

  const err = e => e?.response?.data?.error ?? e?.response?.data?.errors?.[0] ?? "Erreur.";
  const lignes = data?.lignes ?? [];
  const fige = !!data?.fige;
  const bloque = ["resilie", "archive", "cloture"].includes(statut);

  async function handleAdd() {
    const prix = parseFloat(nouveau.prix);
    if (!nouveau.code_article) return addToast("Choisissez un article Sage X3.", "error");
    if (isNaN(prix) || prix < 0) return addToast("Saisissez un prix valide.", "error");
    try {
      await addMut.mutateAsync({ code_article: nouveau.code_article, prix_contrat: prix, unite: nouveau.unite || null, date_effet: nouveau.date_effet || null });
      setNouveau({ code_article: "", designation: "", unite: "", prix: "", date_effet: "" });
      addToast("Article ajouté au barème du contrat.", "success");
    } catch (e) {
      const msg = err(e);
      addToast(msg === "DUPLICATE" ? "Cet article est déjà dans le barème du contrat." : msg, "error");
    }
  }

  async function run(id, fn, okMsg) {
    setBusyId(id);
    try { await fn(); if (okMsg) addToast(okMsg, "success"); }
    catch (e) { addToast(err(e), "error"); }
    finally { setBusyId(null); }
  }

  async function handleValiderSelection() {
    if (selected.length === 0) return;
    try {
      await validerBulk.mutateAsync(selected);
      addToast(`${selected.length} prix validé(s).`, "success");
      setSelected([]);
    } catch (e) { addToast(err(e), "error"); }
  }

  return (
    <div className="space-y-3">
      {fige ? (
        <p className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
          <strong>Prix figés à l'activation du contrat.</strong> Les évolutions du barème général ou du chantier ne les modifient plus.
          Toute modification passe par une validation du DACC.
        </p>
      ) : (
        <p className="rounded-md border border-ink-900/15 bg-surface-50 px-3 py-2 text-xs text-ink-900">
          <strong>Prix vivants.</strong> Ce contrat suit le barème de son chantier (hérité du barème général) : seuls les écarts sont à saisir.
          Les prix seront figés à l'activation, qui est impossible tant qu'un écart attend la validation DACC.
        </p>
      )}
      {!bloque && peutGererBareme && (
        <div className="space-y-3 rounded-xl border border-dashed border-line-200 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">Ajouter un article Sage X3</p>
          <div className="grid gap-3 md:grid-cols-[1fr_110px_140px_140px_auto] items-end">
            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Article (classes MTX, BAS, PRP)</label>
              <ArticleX3Select
                value={nouveau.code_article}
                classe="MTX,BAS,PRP"
                onSelect={a => {
                  if (!a) return setNouveau(n => ({ ...n, code_article: "", designation: "", unite: "", prix: "", date_effet: "" }));
                  const existant = lignes.find(l => l.code_article === a.code_article || l.code === a.code_article);
                  setNouveau(n => ({
                    ...n,
                    code_article: a.code_article,
                    designation: a.designation,
                    unite: a.unite ?? n.unite,
                    prix: existant?.prix_effectif != null ? String(existant.prix_effectif) : existant?.prix != null ? String(existant.prix) : n.prix,
                  }));
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Unité</label>
              <SearchSelect value={nouveau.unite}
                onChange={e => setNouveau(n => ({ ...n, unite: e.target.value }))}
                placeholder="Unité X3"
                className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100">
                <option value="">— Unité —</option>
                {["T","KG","L","M3","M2","ML","M","SAC","U","PC","BARRE","H","JOUR","MOIS"].map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </SearchSelect>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Prix chantier = Prix appliqué (FCFA)</label>
              <input type="number" min="0" step="any" value={nouveau.prix}
                onChange={e => setNouveau(n => ({ ...n, prix: e.target.value }))}
                className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-right text-[13px] tabular-nums text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Date d'effet (option)</label>
              <input type="date" value={nouveau.date_effet}
                onChange={e => setNouveau(n => ({ ...n, date_effet: e.target.value }))}
                className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
            </div>
            <button onClick={handleAdd} disabled={addMut.isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60">
              {addMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Ajouter
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button onClick={() => telechargerModeleBareme(
            lignes.map(l => ({ code: l.code, designation: l.designation, unite: l.unite, prix: l.prix_effectif, prix_chantier: l.prix_herite,
              provenance: l.source === "contrat" ? "Écart du contrat" : "Barème chantier" })),
            "bareme_contrat", [["Prix du chantier", "prix_chantier"], ["Provenance", "provenance"]])}
          title="Fichier Excel (CodeArticle, Désignation, Unité, Prix unitaire) pré-rempli avec les prix appliqués au contrat"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 transition-colors hover:bg-surface-50 hover:border-ink-300">
          <Download className="h-3.5 w-3.5" /> Exporter en Excel
        </button>
        {!bloque && peutGererBareme && (
          <button onClick={() => setShowImport(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-green-600 bg-white px-3 text-[13px] font-medium text-green-600 transition-colors hover:bg-green-50">
            <Upload className="h-3.5 w-3.5" /> Importer un fichier
          </button>
        )}
      </div>
      {showImport && (
        <ImportBaremeDialog
          titre="Importer le barème du contrat"
          description="Modifiez les prix dans le fichier Excel exporté puis réimportez-le : seules les lignes dont le prix a changé sont prises en compte (écarts). Un prix égal à l'hérité du chantier rétablit l'héritage ; après activation, chaque changement est un écart à valider par le DACC. Sans code article, l'article est retrouvé par sa désignation."
          lignesModele={lignes.map(l => ({ code: l.code, designation: l.designation, unite: l.unite, prix: l.prix_effectif }))}
          nomModele="bareme_contrat"
          onAnalyser={({ lignes: l }) => baremeHierarchieService.importContrat(contratId, { lignes: l, appliquer: false })}
          onAppliquer={async ({ lignes: l }) => {
            const r = await baremeHierarchieService.importContrat(contratId, { lignes: l, appliquer: true });
            refreshBareme();
            return r;
          }}
          onClose={() => setShowImport(false)}
        />
      )}
      {peutValiderBareme && selected.length > 0 && (
        <div className="flex items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5">
          <span className="text-[13px] font-medium text-amber-800">{selected.length} ligne{selected.length > 1 ? "s" : ""} sélectionnée{selected.length > 1 ? "s" : ""}</span>
          <button onClick={handleValiderSelection} disabled={validerBulk.isPending}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-green-600 px-3 text-[13px] font-semibold text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60">
            {validerBulk.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3" />}
            Valider la sélection
          </button>
          <button onClick={() => setSelected([])} className="text-xs text-amber-700 hover:underline">Tout désélectionner</button>
        </div>
      )}
      <BaremePrixTable
        rows={lignes}
        level="contrat"
        canValidate={peutValiderBareme}
        disabled={bloque}
        busyId={busyId}
        selected={selected}
        onSelectChange={setSelected}
        onSave={(r, prix, date_effet) => run(r.bareme_id, () => setPrix.mutateAsync({ baremeId: r.bareme_id, prix, date_effet }), "Prix enregistré.")}
        onReset={(r) => run(r.bareme_id, () => reset.mutateAsync(r.bareme_id), "Prix hérité rétabli.")}
        onValider={(r) => run(r.bareme_id, () => valider.mutateAsync(r.contrat_bareme_id), "Prix validé.")}
      />
      <p className="text-[11px] text-ink-400">Ressources humaines et matériel (GMAO) : en attente, non gérés dans le barème.</p>
    </div>
  );
}

// ─── Sub-tab: Cessions ───────────────────────────────────────────
function CessionsTab({ contratId, isNew }) {
  const { data, isLoading } = useEtatsCessionPaginated(
    { contrat_id: contratId ? parseInt(contratId, 10) : null, count: 50 },
    { enabled: !isNew && !!contratId }
  );
  const cessions = data?.data ?? [];
  const { data: peutCreerEC = false } = usePeutFaire("creer_etat_cession");

  const fmtMontant = n => fmtNum(Math.round(n ?? 0));
  const fmtDate    = d => d ? new Date(d).toLocaleDateString("fr-FR") : "—";

  if (isNew) return <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour voir les états de cession.</p>;
  if (isLoading) return <p className="py-8 text-center text-[13px] text-ink-400">Chargement…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-ink-500">{cessions.length} état(s) de cession pour ce contrat</p>
        {peutCreerEC && (
          <Link
            to={`/etats-cession/nouveau?contrat_id=${contratId}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-green-600 px-3 text-xs font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800"
          >
            <Plus className="h-3 w-3" /> Créer un état de cession
          </Link>
        )}
      </div>

      {cessions.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-ink-400">Aucun état de cession pour ce contrat.</p>
      ) : (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line-200">
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Code</th>
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Période</th>
              <th className="pb-2 pr-3 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant</th>
              <th className="pb-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Statut</th>
              <th className="pb-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-100">
            {cessions.map(ec => (
              <tr key={ec.id} className="transition-colors hover:bg-green-50/60">
                <td className="py-2.5 pr-3 font-mono text-xs font-medium text-ink-900">{ec.code}</td>
                <td className="py-2.5 pr-3 text-xs text-ink-500">
                  {fmtDate(ec.periode_debut)} → {fmtDate(ec.periode_fin)}
                </td>
                <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-ink-900">
                  {fmtMontant(ec.montant_total)} FCFA
                </td>
                <td className="py-2.5"><StatusBadge statut={ec.statut} /></td>
                <td className="py-2.5 text-right">
                  <Link to={`/etats-cession/${ec.id}`} className="text-xs font-medium text-green-600 hover:text-green-700">Voir</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ─── Sub-tab: Configuration des circuits par module ──────────────

const ROLES_DEFAUT = [
  "CT", "DT", "DACC", "DCG", "DEX-A", "DEX", "DGA", "DG", "ADEX", "ADAC", "ADCG", "DP", "DPA", "RAF", "DF",
];

const MODULE_LABELS = {
  contrat: "Contrat",
  decompte: "Décompte",
  attachement: "Attachement",
  dqe: "DQE",
  facture: "Facture",
  avenant: "Avenant",
  etat_cession: "État de cession",
};

function CircuitConfigTab({ contratId, isNew }) {
  const { addToast } = useToast();
  const [activeModule, setActiveModule] = useState(null);

  const { data: modulesData, isLoading: modulesLoading } = useCircuitModules();
  const modules = Array.isArray(modulesData) ? modulesData : [];

  // set default module once loaded
  const [moduleInit, setModuleInit] = useState(false);
  if (!moduleInit && modules.length > 0) {
    setActiveModule(modules[0]);
    setModuleInit(true);
  }

  const {
    data: circuitData,
    isLoading: circuitLoading,
    isError: circuitError,
  } = useContratCircuitConfig(contratId, activeModule);

  const saveM   = useSaveContratCircuit(contratId, activeModule);
  const copierM = useCopierDefautCircuit(contratId, activeModule);
  const deleteM = useDeleteContratEtape(contratId, activeModule);

  // local etapes state
  const [etapes, setEtapes] = useState([]);
  const [circuitId, setCircuitId] = useState(null);
  const [typeCircuit, setTypeCircuit] = useState("sequentiel");
  const [seuilValidation, setSeuilValidation] = useState(1);

  // sync from server
  useEffect(() => {
    if (circuitData && circuitData.etapes) {
      setCircuitId(circuitData.id ?? null);
      setTypeCircuit(circuitData.type_circuit ?? "sequentiel");
      setSeuilValidation(circuitData.seuil_validation ?? 1);
      setEtapes(
        [...circuitData.etapes].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0)).map((e) => ({ ...e, _key: e.id ?? Math.random() }))
      );
    } else if (circuitError || (circuitData && !circuitData.etapes)) {
      setCircuitId(null);
      setTypeCircuit("sequentiel");
      setSeuilValidation(1);
      setEtapes([]);
    }
  }, [circuitData, circuitError, activeModule]);

  if (isNew) return <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour configurer les circuits.</p>;

  const hasCircuit = circuitData && circuitData.etapes;

  function addEtape() {
    setEtapes((prev) => [
      ...prev,
      { _key: Math.random(), libelle: "", role_id: null, profil_code: "", obligatoire: true, ordre: prev.length + 1 },
    ]);
  }

  function removeEtape(key) {
    const etape = etapes.find((e) => e._key === key);
    if (etape?.id) {
      deleteM.mutate(etape.id, {
        onSuccess: () => setEtapes((prev) => prev.filter((e) => e._key !== key)),
        onError: () => addToast("Erreur lors de la suppression.", "error"),
      });
    } else {
      setEtapes((prev) => prev.filter((e) => e._key !== key));
    }
  }

  function moveEtape(key, dir) {
    setEtapes((prev) => {
      const idx = prev.findIndex((e) => e._key === key);
      const next = [...prev];
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= next.length) return prev;
      [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
      return next.map((e, i) => ({ ...e, ordre: i + 1 }));
    });
  }

  function updateEtape(key, field, value) {
    setEtapes((prev) =>
      prev.map((e) => (e._key === key ? { ...e, [field]: value } : e))
    );
  }

  async function handleSave() {
    try {
      const payload = {
        contrat_id: contratId,
        module: activeModule,
        type_circuit: typeCircuit,
        seuil_validation: parseInt(seuilValidation, 10) || 1,
        etapes: etapes.map((e, i) => ({
          ...(e.id ? { id: e.id } : {}),
          ordre: i + 1,
          libelle: e.libelle,
          role_id: e.role_id ?? null,
          profil_code: e.profil_code,
          obligatoire: e.obligatoire,
        })),
      };
      await saveM.mutateAsync(payload);
      addToast("Circuit enregistré.", "success");
    } catch {
      addToast("Erreur lors de l'enregistrement.", "error");
    }
  }

  async function handleCopier() {
    try {
      await copierM.mutateAsync({ contrat_id: contratId, module: activeModule });
      addToast("Circuit copié depuis le défaut.", "success");
    } catch {
      addToast("Erreur lors de la copie.", "error");
    }
  }

  return (
    <div className="space-y-5">
      {/* Module tabs */}
      {modulesLoading ? (
        <div className="h-9 w-64 animate-pulse rounded-md bg-line-100" />
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {modules.map((m) => (
            <button
              key={m}
              onClick={() => setActiveModule(m)}
              className={`inline-flex h-8 items-center rounded-md px-3 text-xs font-semibold transition-colors ${
                activeModule === m
                  ? "bg-green-600 text-white"
                  : "bg-surface-50 text-ink-700 hover:bg-line-100"
              }`}
            >
              {MODULE_LABELS[m] ?? m}
            </button>
          ))}
        </div>
      )}

      {/* Circuit body */}
      {activeModule && (
        <div className="space-y-4 rounded-xl border border-line-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-ink-900">
              Circuit — {MODULE_LABELS[activeModule] ?? activeModule}
            </h3>
            <button
              onClick={handleCopier}
              disabled={copierM.isPending}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-green-600 bg-white px-3 text-xs font-medium text-green-600 transition-colors hover:bg-green-50 disabled:opacity-50"
            >
              {copierM.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
              Copier depuis défaut
            </button>
          </div>

          {/* Type circuit + seuil */}
          <div className="flex flex-wrap items-end gap-4 rounded-md border border-line-200 bg-surface-50 p-4">
            <div className="min-w-[160px] flex-1">
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Type de circuit</label>
              <select
                value={typeCircuit}
                onChange={e => setTypeCircuit(e.target.value)}
                className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
              >
                <option value="sequentiel">Séquentiel — étape par étape</option>
                <option value="parallele">Parallèle — plusieurs validateurs simultanés</option>
              </select>
            </div>
            {typeCircuit === "parallele" && (
              <div className="min-w-[140px]">
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-wide text-ink-500">
                  Seuil de validation
                  <span className="ml-1 font-normal normal-case text-ink-400">(nb de validateurs requis)</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={etapes.length || 10}
                  value={seuilValidation}
                  onChange={e => setSeuilValidation(e.target.value)}
                  className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                />
              </div>
            )}
            <div className="max-w-xs text-[11px] text-ink-500">
              {typeCircuit === "sequentiel"
                ? "Chaque étape doit être validée avant de passer à la suivante."
                : seuilValidation <= 1
                  ? "1 validateur suffit parmi les étapes (logique OU)."
                  : `${seuilValidation} validateurs requis parmi les étapes (logique ET).`}
            </div>
          </div>

          {circuitLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-md bg-line-100" />
              ))}
            </div>
          ) : !hasCircuit && etapes.length === 0 ? (
            <div className="rounded-lg border border-dashed border-line-200 py-6 text-center">
              <p className="text-[13px] text-ink-400">Aucun circuit configuré — utilise le circuit par défaut.</p>
              <button
                onClick={handleCopier}
                disabled={copierM.isPending}
                className="mt-2 text-xs font-medium text-green-600 hover:text-green-700"
              >
                Copier depuis défaut →
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {etapes.map((etape, idx) => (
                <div
                  key={etape._key}
                  className="flex items-center gap-2 rounded-md border border-line-200 bg-surface-50 px-3 py-2.5"
                >
                  <span className="w-12 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                    Étape {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={etape.libelle ?? ""}
                    onChange={(e) => updateEtape(etape._key, "libelle", e.target.value)}
                    placeholder="Libellé…"
                    className="h-8 min-w-0 flex-1 rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                  />
                  <select
                    value={etape.profil_code ?? ""}
                    onChange={(e) => updateEtape(etape._key, "profil_code", e.target.value)}
                    className="h-8 rounded-md border border-line-200 bg-white px-2 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                  >
                    <option value="">— Rôle —</option>
                    {ROLES_DEFAUT.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => updateEtape(etape._key, "obligatoire", !etape.obligatoire)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                      etape.obligatoire
                        ? "border-red-200 bg-red-50 text-red-600"
                        : "border-line-200 bg-white text-ink-500"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${etape.obligatoire ? "bg-red-500" : "bg-ink-300"}`} />
                    {etape.obligatoire ? "Bloquant" : "Facultatif"}
                  </button>
                  <div className="flex shrink-0 gap-1">
                    <button
                      onClick={() => moveEtape(etape._key, -1)}
                      disabled={idx === 0}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-line-100 hover:text-ink-900 disabled:opacity-30"
                      title="Monter"
                    >
                      ↑
                    </button>
                    <button
                      onClick={() => moveEtape(etape._key, 1)}
                      disabled={idx === etapes.length - 1}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-line-100 hover:text-ink-900 disabled:opacity-30"
                      title="Descendre"
                    >
                      ↓
                    </button>
                    <button
                      onClick={() => removeEtape(etape._key)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      title="Supprimer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              onClick={addEtape}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-green-600 transition-colors hover:text-green-700"
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter une étape
            </button>
            <button
              onClick={handleSave}
              disabled={saveM.isPending || etapes.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-50"
            >
              {saveM.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Enregistrer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-tab: Circuit de validation ─────────────────────────────
function CircuitContratTab({ contrat, contratId, isNew }) {
  const { addToast }    = useToast();
  const [showRejet, setShowRejet]     = useState(false);
  const [motifRejet, setMotifRejet]   = useState("");
  const { currentUser } = useUser();

  const { data: circuit = [] } = useContratCircuit();
  const soumettreM = useSoumettreContrat();
  const validerM   = useValiderContrat();
  const rejeterM   = useRejeterContrat();

  if (isNew) return <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour accéder au circuit.</p>;

  const statut      = contrat?.statut ?? "brouillon";
  const validations = contrat?.validations ?? [];
  const etapes      = [...circuit].sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
  const lastEtape   = etapes[etapes.length - 1];

  const steps = [
    { statut: "brouillon", label: "Création",  profil: null },
    ...(etapes.length > 0
      ? [{ statut: etapes[0].statut_avant, label: "Soumis", profil: null }]
      : [{ statut: "soumis", label: "Soumis", profil: null }]),
    ...etapes.map(e => ({ statut: e.statut_apres, label: e.profil_code.toUpperCase(), profil: e.profil_code, etape: e })),
    { statut: "actif", label: "Actif", profil: null },
  ];

  const currentIdx   = steps.findIndex(s => s.statut === statut);
  const currentEtape = etapes.find(e => e.statut_avant === statut);
  const isAfterLast  = !!(lastEtape && statut === lastEtape.statut_apres);
  const isTerminal   = statut === "actif" || statut === "rejete";

  const userRole    = currentUser?.role?.designation?.toLowerCase() ?? "";
  const isAdmin     = userRole === "admin";
  const canValidate = isAdmin || !currentEtape || userRole === currentEtape.profil_code?.toLowerCase();

  const findVal    = (profil) => validations.find(v => v.profil_code === profil && v.action === "valide");
  const soumisVal  = validations.find(v => v.action === "soumis");
  const fmtD       = d => d ? new Date(d).toLocaleDateString("fr-FR") : "—";

  async function handleSoumettre() {
    try {
      await soumettreM.mutateAsync(parseInt(contratId));
      addToast("Contrat soumis au circuit.", "success");
    } catch (err) { addToast(err?.response?.data?.errors?.[0] ?? "Erreur.", "error"); }
  }

  async function handleValider() {
    try {
      await validerM.mutateAsync(parseInt(contratId));
      addToast("Étape validée.", "success");
    } catch (err) { addToast(err?.response?.data?.errors?.[0] ?? "Erreur.", "error"); }
  }

  async function handleRejeter(motif) {
    try {
      await rejeterM.mutateAsync({ id: parseInt(contratId), motif });
      addToast("Contrat rejeté.", "success");
    } catch (err) { addToast(err?.response?.data?.errors?.[0] ?? "Erreur.", "error"); }
  }

  return (
    <div className="space-y-6">
      {/* Stepper */}
      <div className="rounded-xl border border-line-200 bg-surface-50 p-5">
        <p className="mb-4 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Circuit de validation</p>

        {circuit.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-[13px] text-ink-400">Aucun circuit configuré pour les contrats.</p>
            <a href="/parametrage" className="mt-1 inline-block text-xs font-medium text-green-600 hover:text-green-700">Configurer dans Paramétrage → Circuit →</a>
          </div>
        ) : statut === "rejete" ? (
          <div className="flex items-center gap-2 text-[13px] font-medium text-red-600">
            <XCircle className="h-4 w-4" /> Rejeté
            {contrat?.motif_rejet && (
              <span className="ml-2 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-normal text-red-700">
                {contrat.motif_rejet}
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-start gap-0">
            {steps.map((step, idx) => {
              const done    = idx < currentIdx;
              const current = idx === currentIdx;
              const val     = step.profil ? findVal(step.profil) : step.statut === "soumis" ? soumisVal : null;
              return (
                <div key={step.statut} className="flex flex-1 flex-col items-center">
                  <div className="flex w-full items-center">
                    <div className={`h-0.5 flex-1 ${idx === 0 ? "opacity-0" : done ? "bg-green-600" : "bg-line-200"}`} />
                    <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition-colors
                      ${done ? "border-green-600 bg-green-600 text-white" : current ? "border-green-600 bg-white text-green-600" : "border-line-200 bg-white text-ink-300"}`}>
                      {done ? <CheckCircle2 className="h-4 w-4" /> : current ? <Clock className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
                    </div>
                    <div className={`h-0.5 flex-1 ${idx === steps.length - 1 ? "opacity-0" : done ? "bg-green-600" : "bg-line-200"}`} />
                  </div>
                  <div className="mt-2 w-full px-1 text-center">
                    <p className={`text-xs font-semibold ${done ? "text-green-700" : current ? "text-ink-900" : "text-ink-400"}`}>{step.label}</p>
                    {val ? (
                      <>
                        <p className="mt-0.5 text-[10px] text-green-700">{fmtD(val.validated_at)}</p>
                        {val.user && <p className="truncate text-[10px] text-ink-500">{val.user.prenom} {val.user.nom}</p>}
                      </>
                    ) : current && step.profil ? (
                      <p className="mt-0.5 text-[10px] text-amber-600">En attente</p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Actions */}
        {!isTerminal && circuit.length > 0 && (
          <div className="mt-5 space-y-3 border-t border-line-200 pt-4">
            {statut === "brouillon" && (
              <button onClick={handleSoumettre} disabled={soumettreM.isPending}
                className="inline-flex h-9 items-center rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60">
                Soumettre au circuit
              </button>
            )}
            {statut !== "brouillon" && !isAfterLast && canValidate && !showRejet && (
              <div className="flex gap-2">
                <button onClick={handleValider} disabled={validerM.isPending}
                  className="inline-flex h-9 items-center rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60">
                  Valider — {currentEtape?.profil_code?.toUpperCase() ?? ""}
                </button>
                <button onClick={() => setShowRejet(true)}
                  className="inline-flex h-9 items-center rounded-md bg-red-500 px-4 text-[13px] font-medium text-white transition-colors hover:bg-red-600">
                  Rejeter
                </button>
              </div>
            )}
            {statut !== "brouillon" && !isAfterLast && !canValidate && (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                En attente de validation par <strong>{currentEtape?.profil_code?.toUpperCase()}</strong>. Vous n'avez pas le profil requis.
              </p>
            )}
            {showRejet && (
              <div className="flex flex-wrap gap-2">
                <input autoFocus placeholder="Motif du rejet (obligatoire)…" value={motifRejet}
                  onChange={e => setMotifRejet(e.target.value)}
                  className="h-9 min-w-[240px] flex-1 rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-red-400 focus:outline-none focus:ring-2 focus:ring-red-100" />
                <button onClick={() => { handleRejeter(motifRejet); setShowRejet(false); setMotifRejet(""); }}
                  disabled={!motifRejet.trim()}
                  className="inline-flex h-9 items-center rounded-md bg-red-500 px-4 text-[13px] font-medium text-white hover:bg-red-600 disabled:opacity-50">
                  Confirmer
                </button>
                <button onClick={() => { setShowRejet(false); setMotifRejet(""); }}
                  className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] text-ink-700 hover:bg-surface-50">
                  Annuler
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Historique */}
      {validations.length > 0 && (
        <div>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Historique</h3>
          <div className="space-y-2">
            {validations.map((v, i) => (
              <div key={i} className="flex items-start gap-3 text-[13px]">
                <div className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${v.action === "valide" ? "bg-green-600" : v.action === "soumis" ? "bg-green-400" : "bg-red-500"}`} />
                <div>
                  <span className="font-medium text-ink-900">{v.libelle}</span>
                  {v.user && <span className="text-ink-500"> — {v.user.prenom} {v.user.nom}</span>}
                  <span className="ml-2 text-xs text-ink-400">{fmtD(v.validated_at)}</span>
                  {v.motif && <p className="mt-0.5 text-xs text-red-600">{v.motif}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-tab: Pièces jointes ────────────────────────────────────
const CATEGORIES_PJ = [
  { value: "offre_initiale",    label: "Offre initiale" },
  { value: "comparatif_offres", label: "Comparatif offres" },
  { value: "contrat_signe",     label: "Contrat signé" },
  { value: "avenant",           label: "Avenant" },
  { value: "autre",             label: "Autre" },
];

function PiecesJointesTab({ contratId, isNew }) {
  const { addToast }  = useToast();
  const [categorie, setCategorie]     = useState("offre_initiale");
  const [filterCat, setFilterCat]     = useState("all");
  const [dragging, setDragging]       = useState(false);
  const [confirmDel, setConfirmDel]   = useState(null);

  const { data: pieces = [], isLoading } = usePiecesJointes(!isNew ? parseInt(contratId) : null);
  const uploadMut = useUploadPieceJointe();
  const deleteMut = useDeletePieceJointe();

  if (isNew) return <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour gérer les pièces jointes.</p>;

  const filtered = filterCat === "all" ? pieces : pieces.filter(p => p.categorie === filterCat);

  const counts = CATEGORIES_PJ.reduce((acc, c) => {
    acc[c.value] = pieces.filter(p => p.categorie === c.value).length;
    return acc;
  }, {});

  async function handleFiles(files) {
    for (const file of Array.from(files)) {
      if (file.size > 10 * 1024 * 1024) {
        addToast(`${file.name} dépasse 10 MB.`, "error");
        continue;
      }
      try {
        await uploadMut.mutateAsync({ contrat_id: parseInt(contratId), categorie, fichier: file });
        addToast(`${file.name} ajouté.`, "success");
      } catch (err) {
        addToast(err?.response?.data?.errors?.[0] ?? `Erreur upload ${file.name}.`, "error");
      }
    }
  }

  async function handleDelete(pj) {
    try {
      await deleteMut.mutateAsync({ id: pj.id, contrat_id: parseInt(contratId) });
      addToast("Fichier supprimé.", "success");
      setConfirmDel(null);
    } catch {
      addToast("Erreur lors de la suppression.", "error");
    }
  }

  async function handleDownload(pj) {
    const token = localStorage.getItem("stt_token");
    const url   = pieceJointeService.downloadUrl(pj.id);
    const resp  = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const blob  = await resp.blob();
    const a     = document.createElement("a");
    a.href      = URL.createObjectURL(blob);
    a.download  = pj.nom_original;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-5">
      {/* Upload zone */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_1fr]">
        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium uppercase tracking-wide text-ink-500">Catégorie</label>
          <SearchSelect
            value={categorie}
            onChange={e => setCategorie(e.target.value)}
            className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
          >
            {CATEGORIES_PJ.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </SearchSelect>
        </div>
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={e => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-6 transition-colors
            ${dragging ? "border-green-600 bg-green-50" : "border-line-200 hover:border-green-600 hover:bg-surface-50"}`}
          onClick={() => !uploadMut.isPending && document.getElementById("pj-file-input").click()}
        >
          {uploadMut.isPending
            ? <><div className="h-5 w-5 animate-spin rounded-full border-2 border-green-600 border-t-transparent" /><p className="text-[13px] text-green-700">Upload en cours…</p></>
            : <><Upload className="h-5 w-5 text-ink-400" /><p className="text-[13px] text-ink-500">Glissez-déposez vos fichiers ici ou <span className="font-medium text-green-600">cliquez pour parcourir</span></p><p className="text-xs text-ink-400">PDF, DOCX, XLSX, JPG, PNG — max 10 MB par fichier</p></>
          }
          <input
            id="pj-file-input"
            type="file"
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
            className="hidden"
            onChange={e => { handleFiles(e.target.files); e.target.value = ""; }}
          />
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-1 border-b border-line-200">
        {[{ value: "all", label: "Toutes", count: pieces.length }, ...CATEGORIES_PJ.map(c => ({ ...c, count: counts[c.value] }))].map(t => (
          <button
            key={t.value}
            onClick={() => setFilterCat(t.value)}
            className={`-mb-px rounded-t-md border-b-2 px-3 py-2 text-xs font-medium transition-colors
              ${filterCat === t.value
                ? "border-green-600 text-green-600"
                : "border-transparent text-ink-500 hover:text-ink-900"}`}
          >
            {t.label}
            {t.count > 0 && (
              <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${filterCat === t.value ? "bg-green-100 text-green-700" : "bg-surface-50 text-ink-500"}`}>
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* File list */}
      {isLoading ? (
        <p className="py-6 text-center text-[13px] text-ink-400">Chargement…</p>
      ) : filtered.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-ink-400">Aucun fichier dans cette catégorie.</p>
      ) : (
        <div className="space-y-2">
          {filtered.map(pj => (
            <div key={pj.id} className="flex items-center gap-3 rounded-md border border-line-200 bg-surface-50 px-4 py-3 transition-colors hover:border-ink-300">
              <File className="h-4 w-4 shrink-0 text-ink-400" strokeWidth={1.75} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium text-ink-900">{pj.nom_original}</p>
                <p className="text-xs text-ink-500">
                  {pj.taille_fmt} · Ajouté le {pj.created_at}
                  {pj.uploaded_by && <span> par {pj.uploaded_by}</span>}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-line-200 bg-white px-2 py-0.5 text-[10px] text-ink-500">
                {CATEGORIES_PJ.find(c => c.value === pj.categorie)?.label ?? pj.categorie}
              </span>
              <button
                onClick={() => handleDownload(pj)}
                title="Télécharger"
                className="rounded-md p-1.5 text-ink-500 transition-colors hover:bg-white hover:text-green-600"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
              {confirmDel === pj.id ? (
                <span className="inline-flex items-center gap-2 text-xs">
                  <span className="text-red-600">Supprimer ?</span>
                  <button onClick={() => handleDelete(pj)} className="font-medium text-red-600 hover:text-red-700">Oui</button>
                  <button onClick={() => setConfirmDel(null)} className="text-ink-400 hover:text-ink-700">Non</button>
                </span>
              ) : (
                <button
                  onClick={() => setConfirmDel(pj.id)}
                  title="Supprimer"
                  className="rounded-md p-1.5 text-ink-400 transition-colors hover:bg-white hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Sub-tab: Avenants ───────────────────────────────────────────
const AVENANT_INIT = { objet: "", montant: "", date_signature: "", observations: "", bon_commande_id: "" };

function AvenantsTab({ contratId, isNew, montantInitial }) {
  const { addToast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(AVENANT_INIT);
  const { data: bcsData } = useBonCommandesByContrat(!isNew ? contratId : null);
  const bcs = bcsData ?? [];
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmValider, setConfirmValider] = useState(null);

  const { data: avenants = [], isLoading } = useAvenantsByContrat(!isNew ? contratId : null);
  const saveMut    = useSaveAvenant();
  const validerMut = useValiderAvenant();
  const deleteMut  = useDeleteAvenant();

  const totalValide = avenants
    .filter(a => a.statut === "valide")
    .reduce((sum, a) => sum + parseFloat(a.montant ?? 0), 0);

  const plafond30    = (montantInitial ?? 0) * 0.30;
  const depasse30    = montantInitial > 0 && totalValide > plafond30;
  const fmt          = n => fmtNum(Math.round(n));

  if (isNew) return (
    <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour gérer les avenants.</p>
  );

  async function handleSave(e) {
    e.preventDefault();
    if (!form.objet.trim() || !form.montant) {
      addToast("Objet et montant sont requis.", "error");
      return;
    }
    // Warning 30% marchés publics
    if (montantInitial > 0) {
      const prospectif = totalValide + parseFloat(form.montant || 0);
      if (prospectif > plafond30) {
        addToast(
          `Avenants cumulés après ajout : ${fmt(prospectif)} FCFA — dépasse 30% du montant initial (plafond : ${fmt(plafond30)} FCFA). Une procédure marchés publics peut être requise.`,
          "warning"
        );
      }
    }
    try {
      await saveMut.mutateAsync({
        contrat_id:       parseInt(contratId, 10),
        bon_commande_id:  form.bon_commande_id ? parseInt(form.bon_commande_id, 10) : null,
        objet:            form.objet.trim(),
        montant:          parseFloat(form.montant),
        date_signature:   form.date_signature || null,
        observations:     form.observations || null,
      });
      addToast("Avenant créé.", "success");
      setForm(AVENANT_INIT);
      setShowForm(false);
    } catch (err) {
      addToast(err.response?.data?.errors?.[0] ?? "Erreur.", "error");
    }
  }

  async function handleValider(id) {
    try {
      await validerMut.mutateAsync(id);
      addToast("Avenant validé — montant actuel du contrat mis à jour.", "success");
    } catch (err) {
      addToast(err.response?.data?.errors?.[0] ?? "Erreur.", "error");
    }
  }

  const [blocageMessage, setBlocageMessage] = useState(null);
  async function handleDelete(id) {
    try {
      await deleteMut.mutateAsync(id);
      addToast("Avenant supprimé.", "success");
      setConfirmDelete(null);
    } catch (err) {
      const data = err.response?.data;
      if (data?.blocage === "references_existantes") {
        setBlocageMessage(data.message);
        setConfirmDelete(null);
      } else {
        addToast(data?.message ?? data?.errors?.[0] ?? "Erreur.", "error");
      }
    }
  }

  return (
    <div className="space-y-4">
      {/* Warning 30% marchés publics */}
      {depasse30 && (
        <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Les avenants validés ({fmt(totalValide)} FCFA) dépassent <strong>30%</strong> du montant initial ({fmt(plafond30)} FCFA).
            Une procédure de passation de marché peut être requise.
          </span>
        </div>
      )}

      {/* Summary bar */}
      {avenants.length > 0 && (
        <div className="flex items-center justify-between rounded-md border border-green-200 bg-green-50 px-4 py-2.5 text-[13px]">
          <span className="font-medium text-green-700">
            {avenants.filter(a => a.statut === "valide").length} avenant(s) validé(s)
          </span>
          <span className="font-bold text-green-700 tabular-nums">
            Impact sur montant actuel : {formatMontant(totalValide)}
          </span>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <p className="py-6 text-center text-[13px] text-ink-400">Chargement…</p>
      ) : avenants.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-ink-400">Aucun avenant pour ce contrat.</p>
      ) : (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line-200">
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Code</th>
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">BC</th>
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Objet</th>
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant</th>
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Signature</th>
              <th className="pb-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Statut</th>
              <th className="pb-2 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-100">
            {avenants.map(a => (
              <tr key={a.id} className="transition-colors hover:bg-green-50/60">
                <td className="py-2.5 pr-3 font-mono text-xs font-medium text-ink-900">{a.code}</td>
                <td className="py-2.5 pr-3 text-xs">
                  {a.bon_commande
                    ? <span className="rounded-full border border-green-200 bg-green-50 px-1.5 py-0.5 font-medium text-green-700">{a.bon_commande.code_x3 ?? a.bon_commande.code}</span>
                    : <span className="text-ink-300">—</span>}
                </td>
                <td className="max-w-[200px] truncate py-2.5 pr-3 text-ink-700">{a.objet}</td>
                <td className={`whitespace-nowrap py-2.5 pr-3 font-semibold tabular-nums ${a.statut === "valide" ? "text-green-700" : "text-ink-700"}`}>
                  {formatMontant(parseFloat(a.montant ?? 0))}
                </td>
                <td className="py-2.5 pr-3 text-xs text-ink-500">
                  {a.date_signature ? formatDate(a.date_signature) : "—"}
                </td>
                <td className="py-2.5">
                  <StatusBadge statut={a.statut} />
                </td>
                <td className="py-2.5 text-right">
                  <span className="inline-flex items-center gap-3">
                    {a.statut === "brouillon" && (
                      <button
                        onClick={() => setConfirmValider(a.id)}
                        disabled={validerMut.isPending}
                        title="Valider l'avenant"
                        className="text-green-600 transition-colors hover:text-green-700 disabled:opacity-40"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => setConfirmDelete(a.id)}
                      title="Supprimer"
                      className="text-ink-400 transition-colors hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Button */}
      <div className="flex justify-end">
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-green-600 px-3 text-xs font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800"
        >
          <Plus className="h-3 w-3" /> Nouvel avenant
        </button>
      </div>

      <ConfirmModal
        open={!!confirmValider}
        title="Valider l'avenant"
        message="Cette action est irréversible. Le montant du contrat sera mis à jour définitivement. Confirmer la validation ?"
        confirmLabel="Valider l'avenant"
        onConfirm={() => { handleValider(confirmValider); setConfirmValider(null); }}
        onCancel={() => setConfirmValider(null)}
      />

      <ConfirmModal
        open={!!confirmDelete}
        title="Supprimer l'avenant"
        message={
          avenants.find(a => a.id === confirmDelete)?.statut === "valide"
            ? "Cet avenant est VALIDÉ. Le supprimer retirera son montant du contrat, supprimera son DQE avenant et recalculera le DQE Actualisé. La suppression sera refusée si des attachements ou décomptes existent déjà pour ce contrat. Confirmer ?"
            : "Cette action est irréversible. L'avenant sera définitivement supprimé. Confirmer ?"
        }
        confirmLabel="Supprimer"
        onConfirm={() => { handleDelete(confirmDelete); }}
        onCancel={() => setConfirmDelete(null)}
      />

      {blocageMessage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" onClick={() => setBlocageMessage(null)}>
          <div className="w-full max-w-md rounded-lg border border-line-200 bg-white shadow-popover" onClick={e => e.stopPropagation()}>
            <div className="flex items-start gap-3 border-b border-line-200 px-5 py-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <h3 className="text-sm font-semibold text-ink-900">Suppression refusée</h3>
                <p className="mt-1 text-[13px] text-ink-700">{blocageMessage}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3">
              <button onClick={() => setBlocageMessage(null)} className="h-8 rounded-md border border-line-200 px-3 text-[13px] font-medium text-ink-700 hover:bg-surface-50">OK</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal overlay */}
      {showForm && (
        <div className="dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4" onClick={() => { setShowForm(false); setForm(AVENANT_INIT); }}>
          <div className="dialog-content w-full max-w-lg rounded-lg border border-line-200 bg-white shadow-popover" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-line-200 px-5 py-4">
              <h3 className="text-sm font-semibold text-ink-900">Nouvel avenant</h3>
              <button onClick={() => { setShowForm(false); setForm(AVENANT_INIT); }} className="rounded-md p-1 text-ink-500 hover:bg-surface-50 hover:text-ink-900">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="grid grid-cols-1 gap-4 px-5 py-4 sm:grid-cols-2">
              {bcs.length > 0 && (
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-[11px] font-medium uppercase tracking-wide text-ink-500">BC associé</label>
                  <SearchSelect
                    value={form.bon_commande_id}
                    onChange={e => setForm(f => ({ ...f, bon_commande_id: e.target.value }))}
                    placeholder="— Aucun BC —"
                    className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                  >
                    <option value="">— Aucun BC —</option>
                    {bcs.map(bc => (
                      <option key={bc.id} value={bc.id}>{bc.numero ?? bc.code_x3 ?? bc.code}</option>
                    ))}
                  </SearchSelect>
                </div>
              )}
              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-[11px] font-medium uppercase tracking-wide text-ink-500">Objet *</label>
                <input
                  type="text"
                  value={form.objet}
                  onChange={e => setForm(f => ({ ...f, objet: e.target.value }))}
                  placeholder="Objet de l'avenant…"
                  className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                  required
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium uppercase tracking-wide text-ink-500">Montant (FCFA) *</label>
                <input
                  type="number"
                  value={form.montant}
                  onChange={e => setForm(f => ({ ...f, montant: e.target.value }))}
                  placeholder="Ex: 5000000 ou -2000000"
                  className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                  required
                />
                <p className="text-[11px] text-ink-500">Négatif pour une diminution de montant.</p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium uppercase tracking-wide text-ink-500">Date de signature</label>
                <input
                  type="date"
                  value={form.date_signature}
                  onChange={e => setForm(f => ({ ...f, date_signature: e.target.value }))}
                  className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className="block text-[11px] font-medium uppercase tracking-wide text-ink-500">Observations</label>
                <textarea
                  value={form.observations}
                  onChange={e => setForm(f => ({ ...f, observations: e.target.value }))}
                  rows={2}
                  placeholder="Observations éventuelles…"
                  className="w-full resize-none rounded-md border border-line-200 bg-white px-2.5 py-2 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-line-200 pt-3 sm:col-span-2 sm:-mx-5 sm:px-5">
                <button
                  type="button"
                  onClick={() => { setShowForm(false); setForm(AVENANT_INIT); }}
                  className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 hover:bg-surface-50 hover:border-ink-300"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={saveMut.isPending}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60"
                >
                  {saveMut.isPending ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Création…</> : <><Plus className="h-3.5 w-3.5" /> Créer l'avenant</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-tab: Bons de commande (Sage X3) ─────────────────────────
// Les BC ne sont jamais créés dans STT : on interroge X3 avec le chantier et le
// sous-traitant du contrat, puis on sélectionne le(s) BC à lier.
function BonCommandeTab({ contratId, isNew }) {
  const { addToast } = useToast();
  const [resultats, setResultats] = useState(null);   // null = pas de recherche lancée
  const [selection, setSelection] = useState([]);
  const [confirmDelier, setConfirmDelier] = useState(null);

  const { data: bcs = [], isLoading } = useBonCommandesByContrat(!isNew ? contratId : null);
  const rechercheMut = useRechercheBonsCommandeX3();
  const lierMut      = useLierBonsCommande(contratId);
  const delierMut    = useDelierBonCommande();

  const fmt = n => fmtNum(Math.round(n ?? 0));
  const apiError = e => e?.response?.data?.errors?.[0] ?? e?.response?.data?.message ?? "Erreur lors de l'appel à Sage X3.";

  const totalHT  = bcs.reduce((s, b) => s + (b.montant_ht ?? 0), 0);
  const totalTTC = bcs.reduce((s, b) => s + (b.montant_ttc ?? 0), 0);

  async function handleRechercher() {
    try {
      const data = await rechercheMut.mutateAsync(parseInt(contratId, 10));
      setResultats(data);
      setSelection(data.filter(r => r.lie_a_ce_contrat).map(r => r.numero));
      if (data.length === 0) addToast("Aucun bon de commande trouvé dans Sage X3 pour ce chantier et ce sous-traitant.", "info");
    } catch (e) {
      setResultats(null);
      addToast(apiError(e), "error");
    }
  }

  function toggle(numero) {
    setSelection(sel => sel.includes(numero) ? sel.filter(n => n !== numero) : [...sel, numero]);
  }

  async function handleLier() {
    const aLier = selection.filter(n => !bcs.some(b => b.numero === n));
    if (aLier.length === 0) { addToast("Aucun nouveau bon de commande sélectionné.", "info"); return; }
    try {
      await lierMut.mutateAsync(aLier);
      addToast(`${aLier.length} bon(s) de commande lié(s) au contrat.`, "success");
      setResultats(null);
      setSelection([]);
    } catch (e) {
      addToast(apiError(e), "error");
    }
  }

  async function handleDelier(id) {
    try {
      await delierMut.mutateAsync(id);
      addToast("Bon de commande détaché du contrat.", "success");
    } catch (e) {
      addToast(apiError(e), "error");
    }
    setConfirmDelier(null);
  }

  if (isNew) {
    return (
      <div className="rounded-xl border border-line-200 bg-white p-6 text-[13px] text-ink-500 shadow-xs">
        Enregistrez d'abord le contrat : les bons de commande Sage X3 sont ensuite recherchés avec son chantier et son sous-traitant.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold text-ink-900">Bons de commande Sage X3</h3>
          <p className="text-[11px] text-ink-500">Récupérés depuis X3 avec le chantier et le sous-traitant du contrat, non modifiables dans STT.</p>
        </div>
        <button
          onClick={handleRechercher}
          disabled={rechercheMut.isPending}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-green-600 bg-white px-3 text-[13px] font-medium text-green-600 transition-colors hover:bg-green-50 disabled:opacity-60"
        >
          {rechercheMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {rechercheMut.isPending ? "Recherche…" : "Récupérer les BC depuis Sage X3"}
        </button>
      </div>

      {/* Résultats de la recherche X3 */}
      {resultats && resultats.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-green-300 bg-white shadow-xs">
          <div className="flex items-center justify-between bg-green-50 px-4 py-2.5 text-xs font-medium text-green-700">
            <span>{resultats.length} bon(s) de commande trouvé(s) dans Sage X3 — cochez ceux à lier au contrat</span>
            <button onClick={() => setResultats(null)} className="text-ink-500 hover:text-ink-900">Fermer</button>
          </div>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line-200">
                <th className="w-10 px-3 py-2"></th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">N° BC</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Date</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant HT</th>
                <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant TTC</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Devise</th>
                <th className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Statut X3</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-100">
              {resultats.map(r => {
                const dejaLie = r.lie_a_ce_contrat;
                const bloque  = r.lie_a_autre_contrat;
                return (
                  <tr key={r.numero} className={bloque ? "opacity-50" : "transition-colors hover:bg-green-50/60"}>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={selection.includes(r.numero)}
                        disabled={dejaLie || bloque}
                        onChange={() => toggle(r.numero)}
                        className="accent-green-600"
                      />
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-ink-900">
                      {r.numero}
                      {dejaLie && <span className="ml-2 rounded border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] text-green-700">Déjà lié</span>}
                      {bloque && <span className="ml-2 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">Lié à un autre contrat</span>}
                    </td>
                    <td className="px-3 py-2 text-xs text-ink-500">{r.date_commande ? new Date(r.date_commande).toLocaleDateString("fr-FR") : "—"}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums text-ink-900">{fmt(r.montant_ht)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-ink-700">{fmt(r.montant_ttc)}</td>
                    <td className="px-3 py-2 text-ink-500">{r.devise ?? "—"}</td>
                    <td className="px-3 py-2 text-xs text-ink-500">{r.statut_x3 ?? "—"} · clôt. {r.cloture_x3 ?? "—"} · récep. {r.receptionne_x3 ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex items-center justify-end gap-2 border-t border-line-200 px-4 py-3">
            <button onClick={() => setResultats(null)} className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 hover:bg-surface-50 hover:border-ink-300">Annuler</button>
            <button
              onClick={handleLier}
              disabled={lierMut.isPending}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60"
            >
              {lierMut.isPending ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Enregistrement…</> : "Lier au contrat"}
            </button>
          </div>
        </div>
      )}

      {/* BC liés au contrat */}
      <div className="overflow-hidden rounded-xl border border-line-200 bg-white shadow-xs">
        {isLoading ? (
          <div className="p-6 text-center text-[13px] text-ink-400">Chargement…</div>
        ) : bcs.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-ink-400">
            Aucun bon de commande lié à ce contrat. Utilisez « Récupérer les BC depuis Sage X3 ».
          </div>
        ) : (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line-200 bg-surface-50">
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">N° BC</th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Date</th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant HT</th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">TVA</th>
                <th className="px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant TTC</th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Devise</th>
                <th className="px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Statut X3</th>
                <th className="w-24 px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-100">
              {bcs.map(b => (
                <tr key={b.id} className="transition-colors hover:bg-green-50/60">
                  <td className="px-4 py-2.5 font-mono text-xs text-ink-900">{b.numero}</td>
                  <td className="px-4 py-2.5 text-ink-500">{b.date_commande ? new Date(b.date_commande).toLocaleDateString("fr-FR") : "—"}</td>
                  <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-ink-900">{fmt(b.montant_ht)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-500">{fmt(b.montant_tva)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-ink-700">{fmt(b.montant_ttc)}</td>
                  <td className="px-4 py-2.5 text-ink-500">{b.devise ?? "—"}</td>
                  <td className="px-4 py-2.5 text-xs text-ink-500">{b.statut_x3 ?? "—"} · clôt. {b.cloture_x3 ?? "—"} · récep. {b.receptionne_x3 ?? "—"}</td>
                  <td className="px-4 py-2.5 text-right">
                    {confirmDelier === b.id ? (
                      <span className="inline-flex items-center gap-2 text-xs">
                        <button onClick={() => handleDelier(b.id)} disabled={delierMut.isPending} className="font-medium text-red-600 hover:text-red-700">Détacher</button>
                        <button onClick={() => setConfirmDelier(null)} className="text-ink-400 hover:text-ink-700">Non</button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirmDelier(b.id)} className="text-xs text-ink-400 hover:text-red-600">Détacher</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line-200 bg-surface-50 text-[13px] font-semibold">
                <td className="px-4 py-2.5 text-ink-900" colSpan={2}>Total ({bcs.length} BC)</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-green-700">{fmt(totalHT)}</td>
                <td className="px-4 py-2.5"></td>
                <td className="px-4 py-2.5 text-right tabular-nums text-ink-900">{fmt(totalTTC)}</td>
                <td colSpan={3}></td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  );
}

// ─── Sub-tab: Attachements ───────────────────────────────────────
const STATUT_COLORS_ATT = {
  "Validé":           "bg-green-50 text-green-700 border border-green-200",
  "Soumis au DACC":   "bg-green-50 text-green-700 border border-green-200",
  "Soumis au DT":     "bg-surface-50 text-ink-700 border border-line-200",
  "En rapprochement": "bg-amber-50 text-amber-700 border border-amber-200",
  "En cours":         "bg-amber-50 text-amber-700 border border-amber-200",
  "Ouvert":           "bg-surface-50 text-ink-500 border border-line-200",
  "Rejeté":           "bg-red-50 text-red-700 border border-red-200",
};

function nextPeriode(contratAtts, dateDebut) {
  // Tri par periodeFin croissant pour trouver le dernier
  const sorted = [...contratAtts].sort((a, b) => (a.periodeFin ?? "").localeCompare(b.periodeFin ?? ""));
  const last = sorted[sorted.length - 1];

  let debut, fin;
  if (!last) {
    // Premier attachement : commence à la date de démarrage du contrat
    debut = dateDebut ? dateDebut.slice(0, 10) : new Date().toISOString().slice(0, 10);
  } else {
    // Lendemain du dernier periodeFin
    if (!last.periodeFin) {
      debut = dateDebut ? dateDebut.slice(0, 10) : new Date().toISOString().slice(0, 10);
    } else {
      const d = new Date(last.periodeFin + "T00:00");
      d.setDate(d.getDate() + 1);
      debut = d.toISOString().slice(0, 10);
    }
  }

  // Fin = 25 du mois de début (ou mois suivant si on est déjà après le 25)
  const d = new Date(debut + "T00:00");
  const finDate = new Date(d.getFullYear(), d.getMonth(), 25);
  if (finDate <= d) finDate.setMonth(finDate.getMonth() + 1);
  fin = finDate.toISOString().slice(0, 10);

  return { periode_debut: debut, periode_fin: fin };
}

function AttachementsTab({ contratId, isNew }) {
  const navigate = useNavigate();
  const { attachements } = useAttachements();

  const numFmt = v => fmtNum(Math.round(v || 0));
  const contratAtts = attachements
    .filter(a => a.contratId === String(contratId))
    .sort((a, b) => (b.periodeDebut ?? "").localeCompare(a.periodeDebut ?? ""));

  if (isNew) return (
    <p className="py-8 text-center text-[13px] text-ink-400">Enregistrez le contrat pour gérer les attachements.</p>
  );

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-ink-500">{contratAtts.length} dossier{contratAtts.length !== 1 ? "s" : ""}</p>

      {contratAtts.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-ink-400">Aucun dossier d'attachement pour ce contrat.</p>
      ) : (
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-b border-line-200">
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Code</th>
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Période</th>
              <th className="pb-2 pr-3 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-500">Statut</th>
              <th className="pb-2 text-right text-[11px] font-semibold uppercase tracking-wide text-ink-500">Montant</th>
              <th className="pb-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-100">
            {contratAtts.map(a => (
              <tr key={a.id} className="transition-colors hover:bg-green-50/60">
                <td className="py-2.5 pr-3 font-medium text-ink-900">{a.code}</td>
                <td className="py-2.5 pr-3 text-xs text-ink-500">{a.periodeDebut} → {a.periodeFin}</td>
                <td className="py-2.5 pr-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUT_COLORS_ATT[a.statut] ?? "bg-surface-50 text-ink-500 border border-line-200"}`}>{a.statut}</span>
                </td>
                <td className="py-2.5 text-right text-xs tabular-nums text-ink-700">
                  {a.montantFinal != null ? `${numFmt(a.montantFinal)} FCFA` : "—"}
                </td>
                <td className="py-2.5 text-right">
                  <button onClick={() => navigate(`/attachements/${a.id}`)} className="text-xs font-medium text-green-600 hover:text-green-700">Voir</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

// ─── DQE Tab ──────────────────────────────────────────────────────
function fmtMontantDqe(v) {
  const n = Number(v) || 0;
  return n.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
function fmtQte(v) {
  const n = Number(v) || 0;
  return n.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

function DqeTab({ contratId, contrat }) {
  const readonly = contrat?.statut === "cloture" || contrat?.statut === "resilie";
  const { addToast } = useToast();

  // Utilisateur connecté
  const { currentUser } = useUser();
  const userRole = currentUser?.role?.designation ?? "";
  const isDT = userRole === "DT";

  // Liste des DQE du contrat
  const { data: dqeListData, isLoading: dqeListLoading } = useDqeList(contratId);
  const dqeList = dqeListData?.data ?? [];

  // DQE sélectionné (par défaut le DQE base)
  const dqeBase = dqeList.find(d => d.type === "base");
  const [selectedDqeId, setSelectedDqeId] = useState(null);
  const activeDqeId = selectedDqeId ?? dqeBase?.id ?? null;

  const { data, isLoading } = useDqe(activeDqeId);
  const saveRubrique   = useSaveRubriqueDqe(contratId, activeDqeId);
  const deleteRubrique = useDeleteRubriqueDqe(contratId, activeDqeId);
  const savePoste      = useSavePosteDqe(contratId, activeDqeId);
  const deletePoste    = useDeletePosteDqe(contratId, activeDqeId);
  const saveLigne      = useSaveLigneDqe(contratId, activeDqeId);
  const deleteLigne    = useDeleteLigneDqe(contratId, activeDqeId);
  const validerDqe     = useValiderDqe(contratId, activeDqeId);

  // Circuit de validation DQE
  const { data: circuitData } = useContratCircuitConfig(contratId, "dqe");
  const circuitEtapes = Array.isArray(circuitData?.etapes) ? circuitData.etapes : Array.isArray(circuitData) ? circuitData : [];

  // Etat local pour le panneau de validation
  const [validObs, setValidObs] = useState("");
  const [validLoading, setValidLoading] = useState(false);
  const [dqeActiveTab, setDqeActiveTab] = useState("lignes"); // "lignes" | "circuit"
  const [showConfirmValider, setShowConfirmValider] = useState(false);

  const rubriques = data?.data || [];
  const total     = data?.total ?? 0;
  const activeDqeReadonly = readonly || data?.dqe?.type === "actualise" || data?.dqe?.statut === "en_validation";

  // Formulaires inline
  const [addingRubrique, setAddingRubrique] = useState(false);
  const [rubForm, setRubForm] = useState({ designation: "", code: "", code_x3: "", bon_commande_id: "" });
  const [editRubId, setEditRubId] = useState(null);
  const [editRubForm, setEditRubForm] = useState({ designation: "", code: "" });

  const [addingPosteFor, setAddingPosteFor] = useState(null);  // rubriqueId
  const [posteForm, setPosteForm] = useState({ numero: "", designation: "" });
  const [editPosteId, setEditPosteId] = useState(null);
  const [editPosteForm, setEditPosteForm] = useState({ numero: "", designation: "" });

  const [addingLigneFor, setAddingLigneFor] = useState(null);  // posteId
  const [ligneForm, setLigneForm] = useState({ code_x3: "", designation: "", unite: "", quantite_prevue: "", prix_unitaire: "" });
  const [editLigneId, setEditLigneId] = useState(null);
  const [editLigneForm, setEditLigneForm] = useState({ code_x3: "", designation: "", unite: "", quantite_prevue: "", prix_unitaire: "" });
  const [confirmBisLigneId, setConfirmBisLigneId] = useState(null); // id ligne EN USE en attente de confirmation

  // Collapse state
  const [collapsedRub, setCollapsedRub] = useState({});
  const [collapsedPoste, setCollapsedPoste] = useState({});
  const toggleRub   = (id) => setCollapsedRub(s => ({ ...s, [id]: !s[id] }));
  const togglePoste = (id) => setCollapsedPoste(s => ({ ...s, [id]: !s[id] }));

  const [showImportDqe, setShowImportDqe] = useState(false);
  const qc = useQueryClient();

  const { data: bcsData } = useBonCommandesByContrat(contratId);
  const bcs = bcsData ?? [];
  const { data: avenantsDqeData } = useAvenantsByContrat(contratId);
  const avenantsDqe = avenantsDqeData ?? [];

  // Confirm delete
  const [confirmDel, setConfirmDel] = useState(null); // { type, id, label }

  // Historique ligne
  const [historiqueModal, setHistoriqueModal] = useState(null); // { ligneId, designation }
  const [historiqueData, setHistoriqueData]   = useState([]);
  const [historiqueLoading, setHistoriqueLoading] = useState(false);

  async function openHistorique(ligne) {
    setHistoriqueModal({ ligneId: ligne.id, designation: ligne.designation });
    setHistoriqueLoading(true);
    try {
      const { data } = await http.get(`/dqe/ligne/${ligne.id}/historique`);
      setHistoriqueData(data.data ?? []);
    } finally {
      setHistoriqueLoading(false);
    }
  }

  const resetAddRub = () => { setAddingRubrique(false); setRubForm({ designation: "", code: "", code_x3: "", bon_commande_id: "" }); };
  const resetAddPoste = () => { setAddingPosteFor(null); setPosteForm({ numero: "", designation: "" }); };
  const resetAddLigne = () => { setAddingLigneFor(null); setLigneForm({ code_x3: "", designation: "", unite: "", quantite_prevue: "", prix_unitaire: "" }); };

  const submitAddRub = async () => {
    if (!rubForm.designation.trim()) return;
    await saveRubrique.mutateAsync({
      designation:     rubForm.designation.trim(),
      code:            rubForm.code.trim() || null,
      code_x3:         rubForm.code_x3.trim() || null,
      bon_commande_id: rubForm.bon_commande_id ? Number(rubForm.bon_commande_id) : null,
    });
    resetAddRub();
  };
  const submitEditRub = async (id) => {
    if (!editRubForm.designation.trim()) return;
    await saveRubrique.mutateAsync({
      id,
      designation:     editRubForm.designation.trim(),
      code:            editRubForm.code?.trim() || null,
      code_x3:         editRubForm.code_x3?.trim() || null,
      bon_commande_id: editRubForm.bon_commande_id ? Number(editRubForm.bon_commande_id) : null,
    });
    setEditRubId(null);
  };
  const submitAddPoste = async (rubriqueId) => {
    if (!posteForm.designation.trim()) return;
    await savePoste.mutateAsync({ rubriqueId, data: { numero: posteForm.numero.trim() || null, designation: posteForm.designation.trim() } });
    resetAddPoste();
  };
  const submitEditPoste = async (id) => {
    if (!editPosteForm.designation.trim()) return;
    await savePoste.mutateAsync({ rubriqueId: 0, data: { id, numero: editPosteForm.numero?.trim() || null, designation: editPosteForm.designation.trim() } });
    setEditPosteId(null);
  };
  const submitAddLigne = async (posteId) => {
    if (!ligneForm.designation.trim()) return;
    await saveLigne.mutateAsync({
      posteId,
      data: {
        code_x3: ligneForm.code_x3.trim() || null,
        designation: ligneForm.designation.trim(),
        unite: ligneForm.unite.trim() || null,
        quantite_prevue: Number(ligneForm.quantite_prevue) || 0,
        prix_unitaire: Number(ligneForm.prix_unitaire) || 0,
      },
    });
    resetAddLigne();
  };
  const submitEditLigneConfirmed = async (id) => {
    if (!editLigneForm.designation.trim()) return;
    const res = await saveLigne.mutateAsync({
      posteId: 0,
      data: {
        id,
        code_x3: editLigneForm.code_x3?.trim() || null,
        designation: editLigneForm.designation.trim(),
        unite: editLigneForm.unite?.trim() || null,
        quantite_prevue: Number(editLigneForm.quantite_prevue) || 0,
        prix_unitaire: Number(editLigneForm.prix_unitaire) || 0,
      },
    });
    if (res?.is_new_bis) {
      addToast("Le prix a changé sur une ligne utilisée dans un décompte — une nouvelle ligne BIS a été créée.", "info");
    }
    setEditLigneId(null);
    setConfirmBisLigneId(null);
  };

  const submitEditLigne = (id, estUtilisee) => {
    if (estUtilisee) {
      setConfirmBisLigneId(id);
    } else {
      submitEditLigneConfirmed(id);
    }
  };

  const doDelete = async () => {
    if (!confirmDel) return;
    if (confirmDel.type === "rubrique") await deleteRubrique.mutateAsync(confirmDel.id);
    else if (confirmDel.type === "poste") await deletePoste.mutateAsync(confirmDel.id);
    else if (confirmDel.type === "ligne") await deleteLigne.mutateAsync(confirmDel.id);
    setConfirmDel(null);
  };

  const liveLigneMontant = (Number(ligneForm.quantite_prevue) || 0) * (Number(ligneForm.prix_unitaire) || 0);
  const liveEditLigneMontant = (Number(editLigneForm.quantite_prevue) || 0) * (Number(editLigneForm.prix_unitaire) || 0);

  if (dqeListLoading) {
    return <div className="py-10 text-center text-[13px] text-ink-500">Chargement du DQE…</div>;
  }

  const labelDqe = (dqe) => {
    if (dqe.type === "base")      return "DQE Base";
    if (dqe.type === "actualise") return "DQE Actualisé";
    if (dqe.type === "avenant")   return `DQE Avenant${dqe.avenant ? ` — ${dqe.avenant.code ?? dqe.avenant_id}` : ` #${dqe.id}`}`;
    return `DQE #${dqe.id}`;
  };

  const statutBadge = (dqe) => {
    if (dqe.statut === "valide") return <span className="rounded-full border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-green-700">Validé</span>;
    if (dqe.statut === "en_validation") return <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">En validation</span>;
    return <span className="rounded-full border border-line-200 bg-surface-50 px-1.5 py-0.5 text-[10px] font-medium text-ink-500">Brouillon</span>;
  };

  return (
    <div className="space-y-4">
      {/* Onglets DQE */}
      {dqeList.length > 0 && (
        <div className="flex flex-wrap gap-2 border-b border-line-200">
          {dqeList.map(dqe => (
            <button
              key={dqe.id}
              onClick={() => setSelectedDqeId(dqe.id)}
              className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-medium transition-colors ${
                activeDqeId === dqe.id
                  ? "border-green-600 text-green-600"
                  : "border-transparent text-ink-500 hover:text-ink-900"
              }`}
            >
              {labelDqe(dqe)}
              {statutBadge(dqe)}
            </button>
          ))}
        </div>
      )}

      {/* Onglets Lignes / Circuit + bouton Valider — uniquement pour DQE base ou avenant */}
      {data?.dqe && (data.dqe.type === "base" || data.dqe.type === "avenant") && (() => {
        const validations = data?.dqe?.validations ?? [];
        const etapeCourante = circuitEtapes.find(e => {
          const pc = e.profil_code ?? e.profil?.code ?? e.code;
          return pc === userRole && !validations.find(v => v.profil_code === pc);
        });
        const pc = etapeCourante ? (etapeCourante.profil_code ?? etapeCourante.profil?.code ?? etapeCourante.code) : null;
        const hasLignes = total > 0;
        const peutValiderNow = !!pc && data.dqe.statut !== "valide" && !readonly && hasLignes;

        return (
          <div className="flex items-center justify-between gap-2 border-b border-line-200">
            <div className="flex gap-1">
              <button
                onClick={() => setDqeActiveTab("lignes")}
                className={`-mb-px border-b-2 px-4 py-2 text-[13px] font-medium transition-colors ${dqeActiveTab === "lignes" ? "border-green-600 text-green-600" : "border-transparent text-ink-500 hover:text-ink-900"}`}
              >
                Lignes DQE
              </button>
              <button
                onClick={() => setDqeActiveTab("circuit")}
                className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-[13px] font-medium transition-colors ${dqeActiveTab === "circuit" ? "border-green-600 text-green-600" : "border-transparent text-ink-500 hover:text-ink-900"}`}
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Circuit
                {data?.dqe?.statut === "valide" && <span className="ml-1 rounded-full border border-green-200 bg-green-50 px-1.5 py-0.5 text-[10px] font-medium text-green-700">Validé</span>}
                {data?.dqe?.statut === "en_validation" && <span className="ml-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">En cours</span>}
              </button>
            </div>
            {peutValiderNow && (
              <button
                onClick={() => setShowConfirmValider(pc)}
                className="mb-1 inline-flex h-8 items-center gap-1.5 rounded-md bg-green-600 px-3 text-xs font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Valider le DQE
              </button>
            )}
          </div>
        );
      })()}

      {/* Panel Circuit */}
      {dqeActiveTab === "circuit" && data?.dqe && (data.dqe.type === "base" || data.dqe.type === "avenant") && (
        <div className="space-y-3 py-2">
          {circuitEtapes.length === 0 ? (
            <p className="py-6 text-center text-[13px] italic text-ink-400">Aucun circuit de validation configuré pour ce contrat.</p>
          ) : (
            <div className="space-y-3">
              {circuitEtapes.map((etape) => {
                const profilCode = etape.profil_code ?? etape.profil?.code ?? etape.code;
                const validations = data?.dqe?.validations ?? [];
                const val = validations.find(v => v.profil_code === profilCode);
                const deja_valide = !!val;
                const peut_valider = !deja_valide && !readonly && userRole === profilCode && data?.dqe?.statut !== "valide";

                return (
                  <div
                    key={etape.id ?? profilCode}
                    className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${
                      deja_valide
                        ? "border-green-200 bg-green-50"
                        : peut_valider
                          ? "border-green-300 bg-green-50/40"
                          : "border-line-200 bg-surface-50"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${deja_valide ? "bg-green-100" : "bg-line-100"}`}>
                        {deja_valide
                          ? <CheckCircle2 className="h-4 w-4 text-green-600" />
                          : <Clock className="h-4 w-4 text-ink-400" />
                        }
                      </div>
                      <div>
                        <div className="text-[13px] font-semibold text-ink-900">{profilCode}</div>
                        {deja_valide ? (
                          <div className="text-xs text-green-700">
                            Validé{val.validated_at ? ` le ${formatDate(val.validated_at)}` : ""}
                            {val.user ? ` par ${val.user.prenom ?? ""} ${val.user.nom ?? ""}`.trim() : ""}
                            {val.observations ? ` — ${val.observations}` : ""}
                          </div>
                        ) : (
                          <div className="text-xs text-ink-500">En attente de validation</div>
                        )}
                      </div>
                    </div>
                    {peut_valider && (
                      <span className="text-xs font-medium text-green-700">C'est votre tour</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-[11px] italic text-ink-500">
            Au moins 1 validation suffit pour que le DQE soit utilisable.
            {(data?.dqe?.validations ?? []).length > 0 && (
              <span className="ml-2 font-semibold text-green-700">
                {data.dqe.validations.length} validation(s) enregistrée(s).
              </span>
            )}
          </p>
        </div>
      )}

      {/* Modal confirmation validation DQE */}
      {showConfirmValider && (
        <div className="dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4">
          <div className="dialog-content w-full max-w-sm rounded-lg border border-line-200 bg-white shadow-popover">
            <div className="border-b border-line-200 px-5 py-4">
              <h3 className="text-sm font-semibold text-ink-900">Confirmer la validation</h3>
            </div>
            <div className="px-5 py-4">
              <p className="text-[13px] text-ink-700">Valider ce DQE en tant que <strong>{showConfirmValider}</strong> ?</p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line-200 px-5 py-3">
              <button onClick={() => setShowConfirmValider(false)} className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 hover:bg-surface-50 hover:border-ink-300">Annuler</button>
              <button
                disabled={validLoading}
                onClick={async () => {
                  setValidLoading(true);
                  try {
                    await validerDqe.mutateAsync({ profil_code: showConfirmValider, observations: validObs.trim() || null });
                    setValidObs("");
                    setShowConfirmValider(false);
                  } finally {
                    setValidLoading(false);
                  }
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-50"
              >
                {validLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Section lignes — masquée si onglet circuit actif */}
      {(dqeActiveTab === "lignes" || !data?.dqe || data.dqe.type === "actualise") && <>

      {/* Header actions + Total */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {!activeDqeReadonly ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setAddingRubrique(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-3 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800"
            >
              <Plus className="h-3.5 w-3.5" /> Ajouter une rubrique
            </button>
            <button
              onClick={() => setShowImportDqe(true)}
              disabled={data?.dqe?.statut === "valide"}
              title={data?.dqe?.statut === "valide" ? "DQE validé — dévalidez avant de réimporter" : ""}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-green-600 bg-white px-3 text-[13px] font-medium text-green-600 transition-colors hover:bg-green-50 disabled:cursor-not-allowed disabled:border-line-200 disabled:text-ink-400 disabled:hover:bg-white"
            >
              <Upload className="h-3.5 w-3.5" /> Importer
            </button>
          </div>
        ) : (
          <div className="text-xs italic text-ink-500">
            {readonly
              ? `Contrat ${contrat?.statut} — lecture seule`
              : data?.dqe?.type === "actualise"
              ? "DQE Actualisé — vue en vigueur (lecture seule)"
              : "DQE en cours de validation — lecture seule"}
          </div>
        )}

        <div className="text-right">
          <div className="text-[11px] font-medium uppercase tracking-wide text-ink-500">Total DQE</div>
          <div className="text-xl font-bold tabular-nums text-green-700">{fmtMontantDqe(total)} FCFA</div>
        </div>
      </div>

      {/* Formulaire ajout rubrique inline */}
      {addingRubrique && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-green-200 bg-green-50 p-3">
          <div className="min-w-[120px]">
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Code interne</label>
            <input
              value={rubForm.code}
              onChange={e => setRubForm(s => ({ ...s, code: e.target.value }))}
              className="h-8 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
              placeholder="RA-01"
              maxLength={20}
            />
          </div>
          <div className="min-w-[120px]">
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Code X3</label>
            <input
              value={rubForm.code_x3}
              onChange={e => setRubForm(s => ({ ...s, code_x3: e.target.value }))}
              className="h-8 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
              placeholder="6A40"
              maxLength={20}
            />
          </div>
          <div className="min-w-[260px] flex-[3]">
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Désignation *</label>
            <input
              autoFocus
              value={rubForm.designation}
              onChange={e => setRubForm(s => ({ ...s, designation: e.target.value }))}
              className="h-8 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
              placeholder="TERRASSEMENTS"
            />
          </div>
          {bcs.length > 0 && (
            <div className="min-w-[180px]">
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-500">Bon de commande</label>
              <SearchSelect
                value={rubForm.bon_commande_id || ""}
                onChange={e => setRubForm(s => ({ ...s, bon_commande_id: e.target.value || "" }))}
                className="h-8 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
              >
                <option value="">— Aucun BC —</option>
                {bcs.map(bc => (
                  <option key={bc.id} value={bc.id}>{bc.numero ?? bc.code_x3 ?? bc.code}</option>
                ))}
              </SearchSelect>
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={submitAddRub}
              disabled={saveRubrique.isPending || !rubForm.designation.trim()}
              className="inline-flex h-8 items-center gap-1 rounded-md bg-green-600 px-3 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-50"
            >
              {saveRubrique.isPending && <Loader2 className="h-3 w-3 animate-spin" />} OK
            </button>
            <button onClick={resetAddRub} className="inline-flex h-8 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] text-ink-900 hover:bg-surface-50 hover:border-ink-300">
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Liste des rubriques */}
      {rubriques.length === 0 && !addingRubrique && (
        <div className="py-10 text-center text-[13px] text-ink-400">
          Aucune rubrique DQE. {!activeDqeReadonly && "Cliquez sur « Ajouter une rubrique » pour commencer."}
        </div>
      )}

      {rubriques.map((rub) => {
        const rubMontant = (rub.postes || []).reduce(
          (s, p) => s + (p.lignes || []).reduce((ss, l) => ss + (Number(l.montant) || 0), 0),
          0
        );
        const isRubCollapsed = !!collapsedRub[rub.id];

        return (
          <div key={rub.id} className="overflow-hidden rounded-xl border border-line-200 shadow-xs">
            {/* Header rubrique */}
            <div className="flex items-center gap-2 border-l-4 border-green-600 bg-green-50 px-3 py-2">
              <button onClick={() => toggleRub(rub.id)} className="rounded p-0.5 text-green-700 hover:bg-green-100">
                {isRubCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {editRubId === rub.id ? (
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <input
                    value={editRubForm.code || ""}
                    onChange={e => setEditRubForm(s => ({ ...s, code: e.target.value }))}
                    className="h-7 w-20 rounded-md border border-line-200 bg-white px-2 text-xs text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                    placeholder="RA-01"
                    maxLength={20}
                  />
                  <input
                    value={editRubForm.code_x3 || ""}
                    onChange={e => setEditRubForm(s => ({ ...s, code_x3: e.target.value }))}
                    className="h-7 w-20 rounded-md border border-line-200 bg-white px-2 text-xs text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                    placeholder="6A40"
                    maxLength={20}
                  />
                  <input
                    autoFocus
                    value={editRubForm.designation}
                    onChange={e => setEditRubForm(s => ({ ...s, designation: e.target.value }))}
                    className="h-7 min-w-[200px] flex-1 rounded-md border border-line-200 bg-white px-2 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                  />
                  {bcs.length > 0 && (
                    <SearchSelect
                      value={editRubForm.bon_commande_id || ""}
                      onChange={e => setEditRubForm(s => ({ ...s, bon_commande_id: e.target.value || "" }))}
                      className="h-7 max-w-[200px] rounded-md border border-line-200 bg-white px-2 text-xs text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                    >
                      <option value="">— Aucun BC —</option>
                      {bcs.map(bc => (
                        <option key={bc.id} value={bc.id}>{bc.numero ?? bc.code_x3 ?? bc.code}</option>
                      ))}
                    </SearchSelect>
                  )}
                  <button onClick={() => submitEditRub(rub.id)} className="inline-flex h-7 items-center rounded-md bg-green-600 px-2 text-xs font-medium text-white hover:bg-green-700">OK</button>
                  <button onClick={() => setEditRubId(null)} className="inline-flex h-7 items-center rounded-md border border-line-200 bg-white px-2 text-xs text-ink-900 hover:bg-surface-50">Annuler</button>
                </div>
              ) : (
                <>
                  <div className="flex-1 text-[13px] font-semibold text-green-700">
                    {rub.code && <span className="mr-2 font-mono text-xs text-ink-500">{rub.code}</span>}
                    {rub.code_x3 && <span className="mr-2 rounded bg-green-100 px-1 font-mono text-xs text-green-700">{rub.code_x3}</span>}
                    RA : {rub.designation}
                    {rub.bon_commande && (
                      <span className="ml-2 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-normal text-amber-700">
                        BC {rub.bon_commande.numero ?? rub.bon_commande.code_x3 ?? rub.bon_commande.code}
                      </span>
                    )}
                  </div>
                  <div className="text-[13px] font-bold tabular-nums text-green-700">{fmtMontantDqe(rubMontant)} FCFA</div>
                  {!activeDqeReadonly && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => { setEditRubId(rub.id); setEditRubForm({ designation: rub.designation, code: rub.code || "", code_x3: rub.code_x3 || "", bon_commande_id: rub.bon_commande_id || "" }); }}
                        className="rounded p-1 text-ink-500 hover:bg-white/60 hover:text-ink-900" title="Modifier"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setConfirmDel({ type: "rubrique", id: rub.id, label: rub.designation })}
                        className="rounded p-1 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Supprimer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Postes */}
            {!isRubCollapsed && (
              <div className="divide-y divide-line-100">
                {(rub.postes || []).map((poste) => {
                  const posteMontant = (poste.lignes || []).reduce((s, l) => s + (Number(l.montant) || 0), 0);
                  const isPosteCollapsed = !!collapsedPoste[poste.id];

                  return (
                    <div key={poste.id}>
                      {/* Header poste */}
                      <div className="flex items-center gap-2 bg-surface-50 px-3 py-2 pl-6">
                        <button onClick={() => togglePoste(poste.id)} className="rounded p-0.5 text-ink-500 hover:bg-line-100 hover:text-ink-900">
                          {isPosteCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>

                        {editPosteId === poste.id ? (
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              value={editPosteForm.numero}
                              onChange={e => setEditPosteForm(s => ({ ...s, numero: e.target.value }))}
                              className="h-7 w-20 rounded-md border border-line-200 bg-white px-2 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                              placeholder="N° (100)"
                              maxLength={20}
                            />
                            <input
                              autoFocus
                              value={editPosteForm.designation}
                              onChange={e => setEditPosteForm(s => ({ ...s, designation: e.target.value }))}
                              className="h-7 flex-1 rounded-md border border-line-200 bg-white px-2 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                            />
                            <button onClick={() => submitEditPoste(poste.id)} className="inline-flex h-7 items-center rounded-md bg-green-600 px-2 text-xs font-medium text-white hover:bg-green-700">OK</button>
                            <button onClick={() => setEditPosteId(null)} className="inline-flex h-7 items-center rounded-md border border-line-200 bg-white px-2 text-xs text-ink-900 hover:bg-surface-50">Annuler</button>
                          </div>
                        ) : (
                          <>
                            <div className="flex-1 text-[13px] font-medium text-ink-700">
                              {poste.numero && <span className="mr-1.5 font-mono text-ink-500">{poste.numero}</span>}
                              {poste.designation}
                            </div>
                            {!activeDqeReadonly && (
                              <button
                                onClick={() => { setAddingLigneFor(poste.id); setCollapsedPoste(s => ({ ...s, [poste.id]: false })); }}
                                className="inline-flex h-7 items-center gap-1 rounded-md border border-green-600 bg-white px-2 text-xs font-medium text-green-600 hover:bg-green-50"
                              >
                                <Plus className="h-3 w-3" /> Ligne
                              </button>
                            )}
                            <div className="text-[13px] font-semibold tabular-nums text-ink-700">{fmtMontantDqe(posteMontant)} FCFA</div>
                            {!activeDqeReadonly && (
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => { setEditPosteId(poste.id); setEditPosteForm({ numero: poste.numero || "", designation: poste.designation }); }}
                                  className="rounded p-1 text-ink-500 hover:bg-line-100 hover:text-ink-900" title="Modifier"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  onClick={() => setConfirmDel({ type: "poste", id: poste.id, label: poste.designation })}
                                  className="rounded p-1 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Supprimer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      {/* Lignes */}
                      {!isPosteCollapsed && (
                        <div className="bg-white px-3 py-2 pl-10">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-line-100 text-ink-500">
                                <th className="w-16 py-1 text-left text-[11px] font-semibold uppercase tracking-wide">Réf</th>
                                <th className="w-24 py-1 text-left text-[11px] font-semibold uppercase tracking-wide">N° Item X3</th>
                                <th className="py-1 text-left text-[11px] font-semibold uppercase tracking-wide">Désignation</th>
                                <th className="w-20 py-1 text-left text-[11px] font-semibold uppercase tracking-wide">U</th>
                                <th className="w-24 py-1 text-right text-[11px] font-semibold uppercase tracking-wide">Qté prévue</th>
                                <th className="w-28 py-1 text-right text-[11px] font-semibold uppercase tracking-wide">PU</th>
                                <th className="w-32 py-1 text-right text-[11px] font-semibold uppercase tracking-wide">Montant</th>
                                {!activeDqeReadonly && <th className="w-16"></th>}
                              </tr>
                            </thead>
                            <tbody>
                              {(poste.lignes || []).length === 0 && (
                                <tr><td colSpan={activeDqeReadonly ? 7 : 8} className="py-2 text-center italic text-ink-400">Aucune ligne</td></tr>
                              )}
                              {(poste.lignes || []).map((ligne, ligneIdx) => (
                                editLigneId === ligne.id ? (
                                  <tr key={ligne.id} className="bg-amber-50/40">
                                    {(() => {
                                      const handleKey = (e) => {
                                        if (e.key === "Enter") { e.preventDefault(); submitEditLigne(ligne.id, ligne.est_utilisee); }
                                        if (e.key === "Escape") setEditLigneId(null);
                                      };
                                      return <>
                                        <td className="w-16 py-1 pr-2">
                                          <span className="rounded bg-line-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-500">{ligne.code}</span>
                                        </td>
                                        <td className="w-24 py-1 pr-2">
                                          <input value={editLigneForm.code_x3 || ""}
                                            onChange={e => setEditLigneForm(s => ({ ...s, code_x3: e.target.value }))}
                                            onKeyDown={handleKey}
                                            placeholder="N° Item X3"
                                            className="h-7 w-full rounded-md border border-line-200 bg-white px-2 font-mono text-xs text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" maxLength={30} />
                                        </td>
                                        <td className="py-1 pr-2">
                                          <input autoFocus value={editLigneForm.designation}
                                            onChange={e => setEditLigneForm(s => ({ ...s, designation: e.target.value }))}
                                            onKeyDown={handleKey}
                                            className="h-7 w-full rounded-md border border-line-200 bg-white px-2 text-xs text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                                        </td>
                                        <td className="pr-2">
                                          <input list="unites-dqe-ligne" value={editLigneForm.unite || ""}
                                            onChange={e => setEditLigneForm(s => ({ ...s, unite: e.target.value.toUpperCase() }))}
                                            onKeyDown={handleKey}
                                            className="h-7 w-20 rounded-md border border-line-200 bg-white px-2 text-xs uppercase text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" maxLength={10} />
                                        </td>
                                        <td className="pr-2">
                                          <input type="text" inputMode="decimal" value={editLigneForm.quantite_prevue}
                                            onChange={e => setEditLigneForm(s => ({ ...s, quantite_prevue: e.target.value.replace(/[^0-9.]/g, "") }))}
                                            onKeyDown={handleKey}
                                            className="h-7 w-full rounded-md border border-line-200 bg-white px-2 text-right text-xs tabular-nums text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                                        </td>
                                        <td className="pr-2">
                                          {isDT ? (
                                            <div className="flex h-7 w-full items-center justify-end gap-1 rounded-md border border-line-100 bg-line-100 px-2 text-right text-xs text-ink-400">
                                              <Lock className="h-2.5 w-2.5 shrink-0" />
                                              <span>{editLigneForm.prix_unitaire || "0"}</span>
                                            </div>
                                          ) : (
                                            <input type="text" inputMode="decimal" value={editLigneForm.prix_unitaire}
                                              onChange={e => setEditLigneForm(s => ({ ...s, prix_unitaire: e.target.value.replace(/[^0-9.]/g, "") }))}
                                              onKeyDown={handleKey}
                                              className="h-7 w-full rounded-md border border-line-200 bg-white px-2 text-right text-xs tabular-nums text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                                          )}
                                        </td>
                                        <td className="pr-2 text-right font-semibold tabular-nums">{fmtMontantDqe(liveEditLigneMontant)}</td>
                                        <td className="pl-1 text-[10px] text-ink-400">↵ Entrée</td>
                                      </>;
                                    })()}
                                  </tr>
                                ) : (
                                  <tr key={ligne.id} className={`border-b border-line-100 transition-colors hover:bg-green-50/60 ${ligne.is_bis ? "bg-amber-50/30" : ""}`}>
                                    <td className="w-16 py-1 pr-2">
                                      <div className="flex items-center gap-1">
                                        <span className="rounded bg-line-100 px-1.5 py-0.5 font-mono text-[10px] text-ink-500">{ligne.code}</span>
                                        {ligne.is_bis && <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-700">BIS</span>}
                                        {ligne.est_utilisee && !ligne.is_bis && <span title="Utilisée dans un décompte — toute modification créera une ligne BIS" className="cursor-help rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-700">EN USE</span>}
                                      </div>
                                    </td>
                                    <td className="w-24 py-1 pr-2">
                                      {ligne.code_x3
                                        ? <span className="rounded bg-green-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-green-700">{ligne.code_x3}</span>
                                        : <span className="text-[10px] text-ink-300">—</span>}
                                    </td>
                                    <td className="py-1 pr-2 text-ink-900">{ligne.designation}</td>
                                    <td className="pr-2 text-ink-700">{ligne.unite || "—"}</td>
                                    <td className="pr-2 text-right tabular-nums text-ink-900">{fmtQte(ligne.quantite_prevue)}</td>
                                    <td className="pr-2 text-right tabular-nums text-ink-900">{fmtMontantDqe(ligne.prix_unitaire)}</td>
                                    <td className="pr-2 text-right font-medium tabular-nums text-ink-900">{fmtMontantDqe(ligne.montant)}</td>
                                    <td>
                                      <div className="flex items-center justify-end gap-1">
                                        <button onClick={() => openHistorique(ligne)}
                                          className="rounded p-0.5 text-ink-400 hover:bg-green-50 hover:text-green-600" title="Historique">
                                          <RotateCcw className="h-3 w-3" />
                                        </button>
                                        {!activeDqeReadonly && (<>
                                          <button
                                            onClick={() => { setEditLigneId(ligne.id); setEditLigneForm({ code_x3: ligne.code_x3 || "", designation: ligne.designation, unite: ligne.unite || "", quantite_prevue: ligne.quantite_prevue, prix_unitaire: ligne.prix_unitaire }); }}
                                            className="rounded p-0.5 text-ink-500 hover:bg-line-100 hover:text-ink-900" title="Modifier"
                                          >
                                            <Pencil className="h-3 w-3" />
                                          </button>
                                          <button
                                            onClick={() => setConfirmDel({ type: "ligne", id: ligne.id, label: ligne.designation })}
                                            className="rounded p-0.5 text-ink-400 hover:bg-red-50 hover:text-red-600" title="Supprimer"
                                          >
                                            <Trash2 className="h-3 w-3" />
                                          </button>
                                        </>)}
                                      </div>
                                    </td>
                                  </tr>
                                )
                              ))}

                              {/* Formulaire ajout ligne inline */}
                              {addingLigneFor === poste.id && !activeDqeReadonly && (
                                <tr className="bg-green-50">
                                  <td className="w-16 py-1 pr-2">
                                    <span className="text-[10px] italic text-ink-400">auto</span>
                                  </td>
                                  <td className="w-24 py-1 pr-2">
                                    <input value={ligneForm.code_x3}
                                      onChange={e => setLigneForm(s => ({ ...s, code_x3: e.target.value }))}
                                      placeholder="N° Item X3"
                                      className="h-7 w-full rounded-md border border-line-200 bg-white px-2 font-mono text-xs text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" maxLength={30} />
                                  </td>
                                  <td className="py-1 pr-2">
                                    <input autoFocus value={ligneForm.designation}
                                      onChange={e => setLigneForm(s => ({ ...s, designation: e.target.value }))}
                                      placeholder="Désignation *"
                                      className="h-7 w-full rounded-md border border-line-200 bg-white px-2 text-xs text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                                  </td>
                                  <td className="w-20 pr-2">
                                    <input list="unites-dqe-ligne" value={ligneForm.unite}
                                      onChange={e => setLigneForm(s => ({ ...s, unite: e.target.value.toUpperCase() }))}
                                      placeholder="U"
                                      className="h-7 w-20 rounded-md border border-line-200 bg-white px-2 text-xs uppercase text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" maxLength={10} />
                                    <datalist id="unites-dqe-ligne">
                                      {["M²","M³","ML","M","T","KG","L","SAC","U","PC","BARRE","H","JOUR","MOIS","FF"].map(u => <option key={u} value={u} />)}
                                    </datalist>
                                  </td>
                                  <td className="pr-2">
                                    <input type="text" inputMode="decimal" value={ligneForm.quantite_prevue}
                                      onChange={e => setLigneForm(s => ({ ...s, quantite_prevue: e.target.value.replace(/[^0-9.]/g, "") }))}
                                      placeholder="Qté"
                                      className="h-7 w-full rounded-md border border-line-200 bg-white px-2 text-right text-xs tabular-nums text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                                  </td>
                                  <td className="pr-2">
                                    {isDT ? (
                                      <div className="flex h-7 w-full items-center justify-end gap-1 rounded-md border border-line-100 bg-line-100 px-2 text-right text-xs text-ink-400" title="DT : quantités uniquement">
                                        <Lock className="h-2.5 w-2.5 shrink-0" />
                                        <span>DT: qté uniquement</span>
                                      </div>
                                    ) : (
                                      <input type="text" inputMode="decimal" value={ligneForm.prix_unitaire}
                                        onChange={e => setLigneForm(s => ({ ...s, prix_unitaire: e.target.value.replace(/[^0-9.]/g, "") }))}
                                        placeholder="PU"
                                        className="h-7 w-full rounded-md border border-line-200 bg-white px-2 text-right text-xs tabular-nums text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100" />
                                    )}
                                  </td>
                                  <td className="pr-2 text-right font-semibold tabular-nums text-green-700">{fmtMontantDqe(liveLigneMontant)}</td>
                                  <td>
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        disabled={saveLigne.isPending || !ligneForm.designation.trim()}
                                        onClick={() => submitAddLigne(poste.id)}
                                        className="rounded-md bg-green-600 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-green-700 disabled:opacity-50"
                                      >OK</button>
                                      <button onClick={resetAddLigne} className="rounded-md border border-line-200 bg-white px-1.5 py-0.5 text-[10px] text-ink-700 hover:bg-surface-50">X</button>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Ajouter poste inline */}
                {!activeDqeReadonly && (
                  <div className="bg-white px-3 py-2 pl-6">
                    {addingPosteFor === rub.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          value={posteForm.numero}
                          onChange={e => setPosteForm(s => ({ ...s, numero: e.target.value }))}
                          placeholder="N° (100)"
                          className="h-8 w-20 rounded-md border border-line-200 bg-white px-2 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                          maxLength={20}
                        />
                        <input
                          autoFocus
                          value={posteForm.designation}
                          onChange={e => setPosteForm(s => ({ ...s, designation: e.target.value }))}
                          placeholder="Désignation du poste"
                          className="h-8 flex-1 rounded-md border border-line-200 bg-white px-2 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                        />
                        <button
                          disabled={savePoste.isPending || !posteForm.designation.trim()}
                          onClick={() => submitAddPoste(rub.id)}
                          className="inline-flex h-8 items-center rounded-md bg-green-600 px-3 text-xs font-medium text-white hover:bg-green-700 active:bg-green-800 disabled:opacity-50"
                        >OK</button>
                        <button onClick={resetAddPoste} className="inline-flex h-8 items-center rounded-md border border-line-200 bg-white px-3 text-xs text-ink-900 hover:bg-surface-50 hover:border-ink-300">Annuler</button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setAddingPosteFor(rub.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-green-600 hover:text-green-700"
                      >
                        <Plus className="h-3 w-3" /> Ajouter un poste
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Confirm delete modal */}
      {confirmDel && (
        <div className="dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4">
          <div className="dialog-content w-full max-w-sm rounded-lg border border-line-200 bg-white shadow-popover">
            <div className="border-b border-line-200 px-5 py-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                <Trash2 className="h-4 w-4 text-ink-500" strokeWidth={1.75} />
                Supprimer {confirmDel.type}
              </h3>
              <p className="mt-1 font-mono text-xs text-ink-500">{confirmDel.label}</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-[13px] text-ink-700">
                {confirmDel.type === "rubrique" && "La rubrique et tous ses postes/lignes seront supprimés."}
                {confirmDel.type === "poste" && "Le poste et toutes ses lignes seront supprimés."}
                {confirmDel.type === "ligne" && "La ligne sera supprimée."}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line-200 px-5 py-3">
              <button onClick={() => setConfirmDel(null)}
                className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 hover:bg-surface-50 hover:border-ink-300">
                Annuler
              </button>
              <button onClick={doDelete}
                className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 transition-colors hover:bg-ink-900 hover:text-white">
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmation BIS */}
      {confirmBisLigneId && (
        <div className="dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4">
          <div className="dialog-content w-full max-w-sm rounded-lg border border-line-200 bg-white shadow-popover">
            <div className="border-b border-line-200 px-5 py-4">
              <h3 className="text-sm font-semibold text-ink-900">Ligne utilisée dans un décompte</h3>
            </div>
            <div className="px-5 py-4">
              <p className="text-[13px] text-ink-700">Cette ligne est déjà utilisée dans un décompte ou attachement. La modification créera automatiquement une <strong>ligne BIS</strong>. Continuer ?</p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line-200 px-5 py-3">
              <button onClick={() => { setConfirmBisLigneId(null); setEditLigneId(null); }} className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 hover:bg-surface-50 hover:border-ink-300">Annuler</button>
              <button onClick={() => submitEditLigneConfirmed(confirmBisLigneId)} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-amber-500 px-4 text-[13px] font-medium text-white transition-colors hover:bg-amber-600">
                Créer une ligne BIS
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modale historique ligne */}
      {historiqueModal && (
        <div className="dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4">
          <div className="dialog-content flex max-h-[80vh] w-full max-w-lg flex-col rounded-lg border border-line-200 bg-white shadow-popover">
            <div className="flex items-center justify-between border-b border-line-200 px-5 py-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-900">Historique des modifications</p>
                <p className="max-w-xs truncate text-xs text-ink-500">{historiqueModal.designation}</p>
              </div>
              <button onClick={() => setHistoriqueModal(null)} className="rounded-md p-1 text-ink-500 hover:bg-surface-50 hover:text-ink-900">
                <XCircle className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-thin p-4">
              {historiqueLoading ? (
                <div className="flex justify-center py-8"><div className="h-5 w-5 animate-spin rounded-full border-2 border-green-600 border-t-transparent" /></div>
              ) : historiqueData.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-ink-400">Aucun historique pour cette ligne.</p>
              ) : (
                <div className="space-y-2">
                  {historiqueData.map(h => (
                    <div key={h.id} className="flex items-start gap-3 rounded-md border border-line-200 bg-surface-50 p-3">
                      <div className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${h.action === 'bis_cree' ? 'bg-amber-500' : h.action === 'modifie' ? 'bg-green-500' : 'bg-green-600'}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${h.action === 'bis_cree' ? 'bg-amber-100 text-amber-700' : h.action === 'modifie' ? 'bg-green-100 text-green-700' : 'bg-green-100 text-green-700'}`}>
                            {h.action === 'bis_cree' ? 'Ligne BIS créée' : h.action === 'modifie' ? 'Modifié' : 'Créé'}
                          </span>
                          {h.champ && <span className="font-mono text-[10px] text-ink-500">{h.champ}</span>}
                        </div>
                        {h.ancienne_valeur && (
                          <p className="mt-1 text-xs text-ink-500">
                            <span className="text-red-500 line-through">{h.ancienne_valeur}</span>
                            <span className="mx-1 text-ink-300">→</span>
                            <span className="font-medium text-green-700">{h.nouvelle_valeur}</span>
                          </p>
                        )}
                        <p className="mt-1 text-[10px] text-ink-400">{h.user ?? "—"} · {h.created_at}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showImportDqe && (
        <ImportDqeModal
          contratId={contratId}
          dqeId={activeDqeId}
          onImported={() => {
            qc.invalidateQueries({ queryKey: ["dqe", activeDqeId] });
            qc.invalidateQueries({ queryKey: ["dqe-list", contratId] });
            setShowImportDqe(false);
          }}
          onClose={() => setShowImportDqe(false)}
        />
      )}
      </> /* fin section lignes */}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────
export default function ContratFormPage() {
  const { id }    = useParams();
  const navigate  = useNavigate();
  const isNew     = !id || id === "nouveau";
  const { addToast } = useToast();

  const TABS_RESERVES = ["attachements", "cessions", "decomptes"];
  const { data: peutVoirOngletsComplets = false } = usePeutFaire("onglets_complets_contrat");
  const { data: peutVoirCircuit = false }         = usePeutFaire("config_circuit_contrat");

  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "info");
  const [motif, setMotif]         = useState("");
  const [pendingStatut, setPendingStatut]   = useState(null);
  const [confirmDelContrat, setConfirmDelContrat]   = useState(false);
  const [confirmArchContrat, setConfirmArchContrat] = useState(false);

  // ── Formulaire ──────────────────────────────────────────────
  const [form, setForm] = useState({
    libelle:         "",
    objet:           "",
    type_contrat:    "",
    montant_initial: "",
    date_debut:      "",
    date_fin_prevue: "",
    chantier_id:     "",
    soustraitant_id: "",
  });

  // ── Remote data ─────────────────────────────────────────────
  const { data: contrat, isLoading, isError } = useContrat(!isNew ? id : null);
  const { data: chantiersData }   = useChantiersList();
  const { data: sttData }         = useSousTraitantsList();
  const contratIdInt = !isNew && id ? parseInt(id, 10) : null;
  const { data: decomptesData }   = useDecomptesPaginated({ contrat_id: contratIdInt, count: 100 });
  const { data: avenantsList = [] } = useAvenantsByContrat(contratIdInt);
  const { data: bcsList = [], isSuccess: bcsLoaded } = useBonCommandesByContrat(contratIdInt);
  const { data: dqeListDataPage } = useDqeList(contratIdInt);
  const dqeBaseStatut = (dqeListDataPage?.data ?? []).find(d => d.type === "base")?.statut ?? null;

  const chantiersList = chantiersData ?? [];
  const sttList       = (sttData ?? []).filter(s => s.statut !== "blackliste");

  const saveMut      = useSaveContrat();
  const statutMut    = useContratStatut();
  const deleteMut    = useDeleteContrat();

  // Populate form when contrat loads (edit mode)
  useEffect(() => {
    if (contrat) {
      setForm({
        libelle:         contrat.libelle          ?? "",
        objet:           contrat.objet           ?? "",
        type_contrat:    contrat.type_contrat     ?? "",
        montant_initial: contrat.montant_initial  ?? "",
        date_debut:      contrat.date_debut      ? contrat.date_debut.substring(0, 10)      : "",
        date_fin_prevue: contrat.date_fin_prevue ? contrat.date_fin_prevue.substring(0, 10) : "",
        chantier_id:     contrat.chantier_id      ?? "",
        soustraitant_id: contrat.soustraitant_id  ?? "",
      });
    }
  }, [contrat]);

  // ── Delete / Archive contrat ─────────────────────────────────
  async function handleDeleteContrat() {
    try {
      await deleteMut.mutateAsync(parseInt(id, 10));
      addToast("Contrat supprimé", "success");
      navigate("/contrats");
    } catch (e) {
      addToast(e?.response?.data?.message ?? "Erreur lors de la suppression", "error");
    }
    setConfirmDelContrat(false);
  }

  async function handleArchiveContrat() {
    try {
      await statutMut.mutateAsync({ id: parseInt(id, 10), statut: "archive" });
      addToast("Contrat archivé", "success");
      setConfirmArchContrat(false);
    } catch (e) {
      addToast(e?.response?.data?.message ?? "Erreur lors de l'archivage", "error");
      setConfirmArchContrat(false);
    }
  }

  // ── Save ────────────────────────────────────────────────────
  async function handleSave() {
    if (!form.libelle.trim() || !form.objet.trim() || !form.chantier_id || !form.soustraitant_id) {
      addToast("Veuillez remplir les champs obligatoires.", "error");
      return;
    }
    const payload = {
      ...form,
      chantier_id:     parseInt(form.chantier_id, 10),
      soustraitant_id: parseInt(form.soustraitant_id, 10),
    };
    if (!isNew) payload.id = parseInt(id, 10);

    try {
      const res = await saveMut.mutateAsync(payload);
      addToast(isNew ? "Contrat créé." : "Contrat mis à jour.", "success");
      if (isNew && res?.data?.id) navigate(`/contrats/${res.data.id}`, { replace: true });
    } catch (err) {
      addToast(err.response?.data?.errors?.[0] ?? "Erreur lors de la sauvegarde.", "error");
    }
  }

  // ── Statut change ────────────────────────────────────────────
  async function handleStatut(newStatut) {
    // Activation : date de début obligatoire
    if (newStatut === "actif" && !contrat?.date_debut) {
      addToast("Renseignez la date de début du contrat avant de l'activer.", "error");
      return;
    }

    const needMotif = ["suspendu", "resilie"].includes(newStatut);
    if (needMotif && !motif.trim()) {
      setPendingStatut(newStatut);
      return;
    }
    try {
      await statutMut.mutateAsync({ id: parseInt(id, 10), statut: newStatut, motif: motif || undefined });
      addToast("Statut mis à jour.", "success");
      setMotif("");
      setPendingStatut(null);
    } catch (err) {
      addToast(err.response?.data?.errors?.[0] ?? "Erreur.", "error");
    }
  }

  // ── Loading / error ─────────────────────────────────────────
  if (!isNew && isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map(i => <SkeletonCard key={i} />)}
      </div>
    );
  }

  if (!isNew && (isError || !contrat)) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <p className="text-base font-semibold text-ink-700">Contrat introuvable</p>
        <button onClick={() => navigate("/contrats")} className="mt-4 text-[13px] font-medium text-green-600 hover:text-green-700">
          Retour à la liste
        </button>
      </div>
    );
  }

  const transitions = TRANSITIONS[contrat?.statut] ?? [];
  const sttSelected = sttList.find(s => s.id === parseInt(form.soustraitant_id, 10));
  const duree       = calcDuree(form.date_debut, form.date_fin_prevue);

  const fmtDate = d => d ? new Date(d).toLocaleDateString("fr-FR") : "—";

  const decomptesList  = decomptesData?.data ?? [];
  const nbAv           = avenantsList.length;
  const nbDec          = decomptesList.length;

  const tabs = [
    // — Contrat —
    { id: "info",         label: "Infos",           icon: Info },
    { id: "parametrage",  label: "Paramétrage",      icon: Hash },
    { id: "avenants",     label: nbAv > 0 ? `Avenants (${nbAv})` : "Avenants", icon: FilePlus },
    ...(peutVoirCircuit ? [{ id: "circuit", label: "Circuit", icon: CheckCircle }] : []),
    // — Exécution —
    { id: "bareme",       label: "Barème", icon: FileText },
    { id: "dqe",          label: "DQE",              icon: FileText },
    { id: "attachements", label: "Attachements",     icon: Paperclip },
    { id: "cessions",     label: "Cessions",         icon: FileText },
    { id: "decomptes",    label: nbDec > 0 ? `Décomptes (${nbDec})` : "Décomptes", icon: FileText },
    // — Financier —
    { id: "bonscommande", label: bcsList.length > 0 ? `BC (${bcsList.length})` : "BC", icon: FileText },
    { id: "factures",     label: "Factures",         icon: Hash },
    { id: "pieces",       label: "PJ",               icon: Upload },
  ].filter(t => peutVoirOngletsComplets || !TABS_RESERVES.includes(t.id));

  return (
    <div className="space-y-5">
      {/* Back button */}
      <button
        onClick={() => navigate("/contrats")}
        className="mb-1 flex items-center gap-1 text-[13px] text-ink-500 transition-colors hover:text-ink-900"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Retour aux contrats
      </button>

      <PageHeader
        title={isNew ? "Nouveau contrat" : (contrat.libelle || contrat.objet || contrat.code)}
        description={isNew
          ? "Remplir les informations du contrat"
          : [contrat.code, contrat.chantier?.designation, contrat.soustraitant?.raison_sociale].filter(Boolean).join(" · ")}
        actions={!isNew && (
          <>
            {["brouillon","soumis","resilie","cloture"].includes(contrat.statut) && (
              <button
                onClick={() => setConfirmArchContrat(true)}
                className="inline-flex items-center gap-1.5 h-9 rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 transition-colors hover:bg-surface-50 hover:border-ink-300"
              >
                <Archive className="h-3.5 w-3.5" /> Archiver
              </button>
            )}
            {["brouillon","soumis"].includes(contrat.statut) && (
              <button
                onClick={() => setConfirmDelContrat(true)}
                className="inline-flex items-center gap-1.5 h-9 rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 transition-colors hover:bg-ink-900 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" /> Supprimer
              </button>
            )}
            <button
              onClick={async () => {
                const token = localStorage.getItem("stt_token");
                const resp = await fetch(`${import.meta.env.VITE_API_BASE}/api/pdf/contrat/${id}`, { headers: { Authorization: `Bearer ${token}` } });
                const blob = await resp.blob();
                const url = URL.createObjectURL(blob);
                window.open(url, "_blank");
                setTimeout(() => URL.revokeObjectURL(url), 60000);
              }}
              className="inline-flex items-center gap-1.5 h-9 rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 transition-colors hover:bg-surface-50 hover:border-ink-300"
            >
              <Download className="h-3.5 w-3.5" /> PDF
            </button>
            {dqeBaseStatut === 'valide' && (
              <button
                onClick={() => navigate(`/decomptes/nouveau?contrat_id=${id}`)}
                className="inline-flex items-center gap-1.5 h-9 rounded-md bg-green-600 px-3 text-[13px] font-medium text-white transition-colors hover:bg-green-700"
              >
                <FilePlus className="h-3.5 w-3.5" /> Nouveau décompte
              </button>
            )}
          </>
        )}
      />

      {/* Badge row — view mode only */}
      {!isNew && (
        <div className="-mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge statut={contrat.statut} />
          {avenantsList.length > 0 && (
            <span className="inline-flex items-center rounded-full border border-green-200 bg-green-50 px-2.5 py-0.5 text-[11px] font-medium text-green-700">
              {avenantsList.length} avenant{avenantsList.length > 1 ? "s" : ""}
            </span>
          )}
          <button
            onClick={() => setActiveTab("decomptes")}
            className="inline-flex items-center gap-1 rounded-full border border-line-200 px-2.5 py-0.5 text-[11px] text-ink-500 transition-colors hover:border-green-600 hover:text-green-600"
          >
            Consulter les décomptes
          </button>
        </div>
      )}

      {/* KPI Bandeau — view mode only */}
      {!isNew && (() => {
        const decomptes      = decomptesData?.data ?? [];
        const VALIDATION_ST  = ["soumis", "valide_ct", "valide_cp", "valide_daf", "valide_dg"];
        const nbPaye         = decomptes.filter(d => d.statut === "paye").length;
        const nbValidation   = decomptes.filter(d => VALIDATION_ST.includes(d.statut)).length;
        const nbBrouillon    = decomptes.filter(d => d.statut === "brouillon").length;
        const montantActuel  = parseFloat(contrat.montant_actuel ?? contrat.montant_initial ?? 0);
        const cumulPaye      = decomptes.filter(d => d.statut === "paye").reduce((s, d) => s + parseFloat(d.montant_ht ?? 0), 0);
        const enValidation   = decomptes.filter(d => VALIDATION_ST.includes(d.statut)).reduce((s, d) => s + parseFloat(d.montant_ht ?? 0), 0);
        const pct            = montantActuel > 0 ? Math.round((cumulPaye / montantActuel) * 100) : 0;
        const actualisé      = avenantsList.some(a => a.statut === "valide");
        const nbAvenants     = avenantsList.length;
        const fmtFull        = n => fmtNum(Math.round(n ?? 0)) + " FCFA";
        const montantInitialHT = parseFloat(contrat.montant_initial ?? 0);
        const avenantsValides  = avenantsList.filter(a => a.statut === "valide");
        const avenantsAttente  = avenantsList.filter(a => a.statut !== "valide");
        const montantAvenants  = avenantsValides.reduce((s, a) => s + parseFloat(a.montant ?? 0), 0);

        return (
          <div className="stagger-in grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {/* Card 1: Montant initial */}
            <div className="col-span-2 rounded-xl border border-line-200 bg-white px-4 py-3 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">Montant HT initial</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-ink-900">{fmtFull(montantInitialHT)}</p>
              {bcsList.length > 0 && <p className="mt-0.5 text-[11px] text-ink-500">{bcsList.length} BC Sage X3 liés</p>}
            </div>
            {/* Card 2: Avenants */}
            <div className="col-span-2 rounded-xl border border-line-200 bg-white px-4 py-3 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">Avenants validés</p>
              <p className={`mt-1 text-[22px] font-bold tabular-nums ${montantAvenants > 0 ? "text-green-700" : "text-ink-400"}`}>
                {montantAvenants > 0 ? "+ " : ""}{fmtFull(montantAvenants)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-500">
                {avenantsValides.length} validé{avenantsValides.length > 1 ? "s" : ""}
                {avenantsAttente.length > 0 && <> · {avenantsAttente.length} en attente</>}
              </p>
            </div>
            {/* Card 3: Montant actualisé */}
            <div className="col-span-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wide text-green-700">Montant actualisé</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-green-700">{fmtFull(montantActuel)}</p>
              <span className="text-[10px] text-ink-500">Somme des BCs X3</span>
            </div>
            {/* Card 4: Réalisé */}
            <div className="col-span-1 rounded-xl border border-line-200 bg-white px-4 py-3 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">Réalisé</p>
              <p className="mt-1 text-[22px] font-bold tabular-nums text-green-700">{pct}%</p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line-100">
                <div className="h-full rounded-full bg-green-600" style={{ width: `${Math.min(pct,100)}%` }} />
              </div>
            </div>
            {/* Card 5: En validation */}
            <div className="col-span-1 rounded-xl border border-line-200 bg-white px-4 py-3 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">En validation</p>
              <p className="mt-1 text-[20px] font-bold tabular-nums text-green-600">{formatMontantCourt(enValidation)}</p>
              <p className="mt-0.5 text-[11px] text-ink-500">{nbValidation} décompte{nbValidation > 1 ? "s" : ""}</p>
            </div>
            {/* Card 6: Décomptes */}
            <div className="col-span-2 rounded-xl border border-line-200 bg-white px-4 py-3 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wide text-ink-500">Décomptes</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {nbPaye > 0 && <span className="rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700">{nbPaye} payé{nbPaye > 1 ? "s" : ""}</span>}
                {nbValidation > 0 && <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">{nbValidation} en cours</span>}
                {nbBrouillon > 0 && <span className="rounded-full border border-line-200 bg-surface-50 px-2 py-0.5 text-[11px] font-medium text-ink-500">{nbBrouillon} brouillon{nbBrouillon > 1 ? "s" : ""}</span>}
                {decomptes.length === 0 && <span className="text-[11px] text-ink-400">Aucun</span>}
              </div>
            </div>
          </div>
        );
      })()}

      {/* BC warning banner */}
      {!isNew && bcsLoaded && bcsList.length === 0 && !["resilie","archive"].includes(contrat.statut) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="flex items-center gap-2 text-[13px] text-amber-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span><strong>Aucun bon de commande Sage X3 lié.</strong> Le montant reste à 0.</span>
          </p>
          <button
            onClick={() => setActiveTab("bonscommande")}
            className="inline-flex h-8 items-center rounded-md border border-amber-300 bg-white px-3 text-[13px] font-medium text-amber-900 transition-colors hover:bg-amber-100"
          >
            Récupérer les BC
          </button>
        </div>
      )}

      {/* Workflow — view mode only */}
      {!isNew && transitions.length > 0 && (
        <div className="rounded-xl border border-line-200 bg-white px-5 py-4 shadow-xs">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Workflow</p>
          <div className="flex flex-wrap items-end gap-2">
            {transitions.map(t => (
              <button
                key={t.statut}
                onClick={() => handleStatut(t.statut)}
                disabled={statutMut.isPending}
                className={`inline-flex h-9 items-center rounded-md px-3 text-[13px] font-medium transition-colors disabled:opacity-50 ${BTN_COLORS[t.color]}`}
              >
                {t.label}
              </button>
            ))}
            {/* Motif input if needed */}
            {pendingStatut && (
              <div className="flex min-w-[280px] flex-1 gap-2">
                <input
                  autoFocus
                  placeholder={`Motif de ${pendingStatut === "resilie" ? "résiliation" : "suspension"}…`}
                  value={motif}
                  onChange={e => setMotif(e.target.value)}
                  className="h-9 flex-1 rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 placeholder:text-ink-400 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                />
                <button
                  onClick={() => handleStatut(pendingStatut)}
                  disabled={!motif.trim() || statutMut.isPending}
                  className="inline-flex h-9 items-center rounded-md bg-ink-900 px-3 text-[13px] font-medium text-white transition-colors hover:bg-ink-700 disabled:opacity-50"
                >
                  Confirmer
                </button>
                <button
                  onClick={() => { setPendingStatut(null); setMotif(""); }}
                  className="inline-flex h-9 items-center rounded-md px-3 text-[13px] text-ink-500 hover:bg-surface-50 hover:text-ink-900"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
          {contrat.motif_suspension && (
            <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <strong>Motif de suspension :</strong> {contrat.motif_suspension}
            </p>
          )}
          {contrat.motif_resiliation && (
            <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              <strong>Motif de résiliation :</strong> {contrat.motif_resiliation}
            </p>
          )}
        </div>
      )}

      {/* Tabs */}
      <div className="overflow-hidden rounded-xl border border-line-200 bg-white shadow-xs">
        <div className="px-2 pt-1">
          <Tabs items={tabs} activeTab={activeTab} onChange={setActiveTab} />
        </div>
        <div className="p-5">

          {/* Tab: Info */}
          {activeTab === "info" && (
            <div className="space-y-7">
              {/* Identification */}
              <div>
                <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Identification</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {!isNew && (
                    <Field label="Code contrat">
                      <ReadonlyVal value={contrat.code} highlight />
                    </Field>
                  )}
                  <Field label="Libellé" required>
                    <Input
                      value={form.libelle}
                      onChange={v => setForm(f => ({ ...f, libelle: v }))}
                      placeholder="Ex: Terrassement gros œuvre Bâtiment A"
                    />
                  </Field>
                  <Field label="Objet" required>
                    <Input
                      value={form.objet}
                      onChange={v => setForm(f => ({ ...f, objet: v }))}
                      placeholder="Objet du contrat"
                    />
                  </Field>
                  <Field label="Type de contrat">
                    <Input
                      value={form.type_contrat}
                      onChange={v => setForm(f => ({ ...f, type_contrat: v }))}
                      placeholder="Ex: Forfait, BPU, dépenses contrôlées…"
                    />
                  </Field>
                  {!isNew && (
                    <Field label="Montant HT (calculé)">
                      <div className="flex h-9 items-center rounded-md border border-line-200 bg-line-100 px-2.5 text-[13px] text-ink-700">
                        {fmtNum(Math.round(parseFloat(contrat?.montant_initial ?? 0)))} FCFA
                      </div>
                      <p className="mt-1 text-[11px] text-ink-500">Somme des BC Sage X3 liés. Non modifiable.</p>
                    </Field>
                  )}
                </div>
              </div>

              {/* Parties */}
              <div>
                <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Parties</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Chantier" required>
                    <SearchSelect
                      value={form.chantier_id}
                      onChange={e => setForm(f => ({ ...f, chantier_id: e.target.value, soustraitant_id: isNew ? "" : f.soustraitant_id }))}
                      className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                    >
                      <option value="">Sélectionner un chantier…</option>
                      {chantiersList.map(c => (
                        <option key={c.id} value={c.id}>{`${c.code} — ${c.designation}`}</option>
                      ))}
                    </SearchSelect>
                    {!isNew && contrat?.chantier_id && (
                      <Link to={`/chantiers/${contrat.chantier_id}`} className="mt-1 inline-block text-xs font-medium text-green-600 hover:text-green-700">
                        Voir le chantier →
                      </Link>
                    )}
                  </Field>
                  <Field label="Sous-traitant" required>
                    <SousTraitantSelect
                      chantierId={form.chantier_id}
                      value={form.soustraitant_id}
                      onChange={e => setForm(f => ({ ...f, soustraitant_id: e.target.value }))}
                      className="h-9 w-full rounded-md border border-line-200 bg-white px-2.5 text-[13px] text-ink-900 focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-100"
                      placeholderOption="Sélectionner un sous-traitant…"
                    />
                    {sttSelected?.statut === "suspendu" && (
                      <div className="mt-2 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        <AlertTriangle className="h-3 w-3" /> Ce sous-traitant est actuellement suspendu.
                      </div>
                    )}
                    {!isNew && contrat?.soustraitant && (
                      <div className="mt-2 space-y-0.5">
                        {contrat.soustraitant.ninea && (
                          <p className="text-xs text-ink-500">NINEA : <span className="font-mono font-medium text-ink-900">{contrat.soustraitant.ninea}</span></p>
                        )}
                        {contrat.soustraitant.telephone && (
                          <p className="text-xs text-ink-500">Tél : <span className="font-medium text-ink-900">{contrat.soustraitant.telephone}</span></p>
                        )}
                        <Link to={`/sous-traitants/${contrat.soustraitant_id}`} className="mt-0.5 inline-block text-xs font-medium text-green-600 hover:text-green-700">
                          Voir la fiche →
                        </Link>
                      </div>
                    )}
                  </Field>
                </div>
              </div>

              {/* Dates */}
              <div>
                <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-ink-500">Dates</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Field label="Date de début">
                    <Input type="date" value={form.date_debut} onChange={v => setForm(f => ({ ...f, date_debut: v }))} />
                  </Field>
                  <Field label="Date de fin prévue">
                    <Input type="date" value={form.date_fin_prevue} onChange={v => setForm(f => ({ ...f, date_fin_prevue: v }))} />
                  </Field>
                  <Field label="Durée">
                    <ReadonlyVal value={duree ?? "—"} />
                  </Field>
                  {!isNew && contrat?.date_fin_reelle && (
                    <Field label="Date de fin réelle">
                      <ReadonlyVal value={fmtDate(contrat.date_fin_reelle)} highlight />
                    </Field>
                  )}
                </div>
              </div>

              {/* Save button */}
              <div className="flex justify-end pt-2">
                <button
                  onClick={handleSave}
                  disabled={saveMut.isPending}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md bg-green-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-green-700 active:bg-green-800 disabled:opacity-60"
                >
                  {saveMut.isPending
                    ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Enregistrement…</>
                    : <><Save className="h-3.5 w-3.5" /> {isNew ? "Créer le contrat" : "Enregistrer"}</>
                  }
                </button>
              </div>
            </div>
          )}

          {/* Tab: Paramétrage financier */}
          {activeTab === "parametrage" && (
            <ParametrageFinancierTab contrat={contrat} avenants={avenantsList} />
          )}

          {/* Tab: Avenants */}
          {activeTab === "avenants" && (
            <AvenantsTab contratId={id} isNew={isNew} montantInitial={contrat?.montant_initial} />
          )}

          {/* Tab: Barème de cessions */}
          {activeTab === "bareme" && (
            <BaremeCessionsTab contratId={id} isNew={isNew} statut={contrat?.statut} />
          )}

          {/* Tab: Cessions */}
          {activeTab === "cessions" && (
            <CessionsTab contratId={id} isNew={isNew} />
          )}

          {/* Tab: Décomptes */}
          {activeTab === "decomptes" && (
            <DecomptesTab decomptes={decomptesList} contratId={id} isNew={isNew} />
          )}

          {/* Tab: Attachements */}
          {activeTab === "attachements" && (
            <AttachementsTab contratId={id} isNew={isNew} />
          )}

          {/* Tab: Pièces jointes */}
          {activeTab === "pieces" && (
            <PiecesJointesTab contratId={id} isNew={isNew} />
          )}

          {/* Tab: DQE */}
          {activeTab === "dqe" && (
            <DqeTab contratId={contrat.id} contrat={contrat} />
          )}

          {/* Tab: Bons de commande */}
          {activeTab === "bonscommande" && (
            <BonCommandeTab contratId={id} isNew={isNew} />
          )}

          {/* Tab: Circuit — configuration par module */}
          {activeTab === "circuit" && (
            <CircuitConfigTab contratId={parseInt(id, 10)} isNew={isNew} />
          )}

          {/* Tab: Factures — placeholder (no contrat_id filter in factureService list) */}
          {activeTab === "factures" && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-200 py-14 text-center">
              <Hash className="h-6 w-6 text-ink-300" strokeWidth={1.5} />
              <p className="text-[13px] font-medium text-ink-700">Factures</p>
              <p className="max-w-sm text-xs text-ink-500">Consultez la liste des factures pour ce contrat.</p>
              <Link to="/factures" className="mt-2 text-xs font-medium text-green-600 hover:text-green-700">
                Voir toutes les factures →
              </Link>
            </div>
          )}

        </div>
      </div>

      {/* ── Modal suppression contrat ── */}
      {confirmDelContrat && (
        <div className="dialog-overlay fixed inset-0 z-50 flex items-center justify-center bg-ink-900/40 p-4">
          <div className="dialog-content w-full max-w-sm rounded-lg border border-line-200 bg-white shadow-popover">
            <div className="border-b border-line-200 px-5 py-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
                <Trash2 className="h-4 w-4 text-ink-500" strokeWidth={1.75} />
                Supprimer le contrat
              </h3>
              <p className="mt-1 font-mono text-xs text-ink-500">{contrat?.code}</p>
            </div>
            <div className="px-5 py-4">
              <p className="text-[13px] text-ink-700">Cette action est irréversible. Le contrat et ses données associées seront supprimés définitivement.</p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line-200 px-5 py-3">
              <button onClick={() => setConfirmDelContrat(false)}
                className="inline-flex h-9 items-center rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 hover:bg-surface-50 hover:border-ink-300">
                Annuler
              </button>
              <button onClick={handleDeleteContrat} disabled={deleteMut.isPending}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-200 bg-white px-3 text-[13px] font-medium text-ink-900 transition-colors hover:bg-ink-900 hover:text-white disabled:opacity-60">
                {deleteMut.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal archivage contrat ── */}
      {confirmArchContrat && (
        <ArchiveContratDialog
          contrat={{
            code: contrat?.code,
            statut: contrat?.statut,
            nbBc: bcsList.length,
            nbAvenants: avenantsList.length,
          }}
          pending={statutMut.isPending}
          onCancel={() => setConfirmArchContrat(false)}
          onConfirm={handleArchiveContrat}
        />
      )}
    </div>
  );
}
