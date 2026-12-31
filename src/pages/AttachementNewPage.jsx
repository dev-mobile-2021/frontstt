import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useAttachements } from "../hooks/useAttachements";
import { useChantiersList } from "../hooks/useChantiers";
import { useContratsPaginated } from "../hooks/useContrats";
import { useDqe, useDqeList } from "../hooks/useDqe";
import { useToast } from "../context/ToastContext";
import SearchSelect from "../components/SearchSelect";

const today = () => new Date().toISOString().slice(0, 10);

export default function AttachementNewPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { attachements, addAttachement } = useAttachements();

  const [chantierId, setChantierId] = useState("");
  const [contratId, setContratId] = useState("");
  const [periodeDebut, setPeriodeDebut] = useState("");
  const [periodeFin, setPeriodeFin] = useState("");
  const [loading, setLoading] = useState(false);

  const { data: chantiers = [] } = useChantiersList();
  const { data: contratsData } = useContratsPaginated(
    chantierId ? { chantier_id: Number(chantierId), count: 200 } : {}
  );
  const contrats = contratsData?.data ?? [];

  const contratIdInt = contratId ? parseInt(contratId, 10) : null;
  // Récupérer la liste des DQE du contrat et utiliser le DQE Actualisé
  // (= DQE en vigueur = base + avenants dont le DQE avenant est validé)
  const { data: dqeListData } = useDqeList(contratIdInt);
  const dqeActualise = (dqeListData?.data ?? []).find(d => d.type === "actualise");
  const { data: dqeData } = useDqe(dqeActualise?.id ?? null);

  // Suggestion de période quand on choisit un contrat
  useEffect(() => {
    if (!contratId) { setPeriodeDebut(""); setPeriodeFin(""); return; }
    const contratAtts = attachements.filter(a => a.contratId === String(contratId));
    const sorted = [...contratAtts].sort((a, b) => (a.periodeFin ?? "").localeCompare(b.periodeFin ?? ""));
    const last = sorted[sorted.length - 1];
    const contrat = contrats.find(c => String(c.id) === String(contratId));

    const safeDate = (val) => {
      if (!val) return null;
      const s = String(val).slice(0, 10);
      const d = new Date(s + "T00:00");
      return isNaN(d.getTime()) ? null : s;
    };

    let debut;
    if (!last) {
      debut = safeDate(contrat?.date_debut) ?? today();
    } else {
      if (!last.periodeFin) {
        debut = safeDate(contrat?.date_debut) ?? today();
      } else {
        const d = new Date(last.periodeFin.slice(0, 10) + "T00:00");
        if (isNaN(d.getTime())) { debut = today(); }
        else { d.setDate(d.getDate() + 1); debut = d.toISOString().slice(0, 10); }
      }
    }
    const d = new Date(debut + "T00:00");
    if (isNaN(d.getTime())) { setPeriodeDebut(today()); setPeriodeFin(""); return; }
    const finDate = new Date(d.getFullYear(), d.getMonth(), 25);
    if (finDate <= d) finDate.setMonth(finDate.getMonth() + 1);
    setPeriodeDebut(debut);
    setPeriodeFin(finDate.toISOString().slice(0, 10));
  }, [contratId, contrats, attachements]);

  // Reset contrat quand chantier change
  useEffect(() => { setContratId(""); }, [chantierId]);

  async function handleCreer() {
    if (!contratId || !periodeDebut || !periodeFin) {
      addToast("Renseignez le contrat et la période.", "error"); return;
    }
    if (periodeFin < periodeDebut) {
      addToast("La date de fin doit être après le début.", "error"); return;
    }
    const overlap = attachements.find(a =>
      a.contratId === String(contratId) &&
      (a.periodeDebut ?? "") <= periodeFin && (a.periodeFin ?? "") >= periodeDebut
    );
    if (overlap) {
      addToast(`Un attachement (${overlap.code}) couvre déjà cette période.`, "error"); return;
    }

    setLoading(true);
    try {
      const rubriques = dqeData?.data ?? [];
      // Regrouper les lignes par code item (DQE Actualisé fusionne base +
      // avenants → une ligne peut apparaître N fois). On somme les quantités
      // marché et montants, on garde le PU (identique entre sources).
      const map = new Map();
      for (const rubrique of rubriques) {
        for (const poste of rubrique.postes ?? []) {
          for (const ligne of poste.lignes ?? []) {
            const key = (ligne.code_x3 || ligne.code || `L${ligne.id}`).trim();
            const qte = parseFloat(ligne.quantite_prevue ?? 0);
            const pu  = parseFloat(ligne.prix_unitaire ?? 0);
            const existing = map.get(key);
            if (existing) {
              existing.quantitePrevueDQE += qte;
              existing.montantMarche     += qte * pu;
            } else {
              map.set(key, {
                id: `dqe-ligne-${ligne.id}`,
                source: "DQE",
                refDQE:              ligne.code ?? "",
                refDQEX3:            ligne.code_x3 ?? "",
                rubriqueCode:        rubrique.code ?? `R${rubrique.id}`,
                rubriqueCodeX3:      rubrique.code_x3 ?? "",
                rubriqueDesignation: rubrique.designation,
                posteNumero:         poste.numero ?? "",
                posteDesignation:    poste.designation,
                designation:         ligne.designation,
                unite:               ligne.unite ?? "",
                quantitePrevueDQE:   qte,
                prixUnitaireHT:      pu,
                montantMarche:       qte * pu,
                quantiteRealisee:    0,
                montant:             0,
              });
            }
          }
        }
      }
      const lignesCSE = Array.from(map.values());
      const contrat = contrats.find(c => String(c.id) === String(contratId));
      const nouveau = await addAttachement({
        contratId: String(contratId),
        chantierId: contrat?.chantier_id ? String(contrat.chantier_id) : chantierId ? String(chantierId) : null,
        periodeDebut,
        periodeFin,
        lignesCSE,
        initiePar: { nom: "CT", roleId: "CT" },
      });
      addToast("Dossier d'attachement créé.", "success");
      navigate(`/attachements/${nouveau.code}`);
    } catch {
      addToast("Erreur lors de la création.", "error");
    } finally {
      setLoading(false);
    }
  }

  const dqeEmpty = contratId && (!dqeData?.data?.length || dqeData.data.every(r => !r.postes?.length || r.postes.every(p => !p.lignes?.length)));

  return (
    <div className="space-y-5">
      {/* En-tête — même style que la fiche détail */}
      <div className="flex items-start gap-3">
        <button onClick={() => navigate("/attachements")} className="mt-0.5 p-2 rounded-xl hover:bg-line-100 text-ink-400 flex-shrink-0">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-ink-900">Nouvel attachement</h1>
            <span className="text-xs font-semibold px-3 py-1 rounded-full border bg-line-100 text-ink-500 border-line-200">Brouillon</span>
          </div>
          <p className="text-sm text-ink-400 mt-0.5">Renseignez les informations pour initier le dossier</p>
        </div>
      </div>

      {/* Formulaire de création */}
      <div className="bg-white rounded-2xl border border-line-200 p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Chantier */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-ink-700">Chantier</label>
            <SearchSelect
              value={chantierId}
              onChange={e => setChantierId(e.target.value)}
              placeholder="— Sélectionner un chantier —"
              className="w-full border border-line-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-300 outline-none bg-white"
            >
              <option value="">— Sélectionner un chantier —</option>
              {chantiers.map(c => (
                <option key={c.id} value={c.id}>{c.code} — {c.designation}</option>
              ))}
            </SearchSelect>
          </div>

          {/* Contrat */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-ink-700">Contrat</label>
            <SearchSelect
              value={contratId}
              onChange={e => setContratId(e.target.value)}
              disabled={!chantierId}
              placeholder="— Sélectionner un contrat —"
              className="w-full border border-line-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-300 outline-none bg-white"
            >
              <option value="">— Sélectionner un contrat —</option>
              {contrats.map(c => (
                <option key={c.id} value={c.id}>{c.code}{c.soustraitant?.raison_sociale ? ` — ${c.soustraitant.raison_sociale}` : ""}</option>
              ))}
            </SearchSelect>
          </div>

          {/* Période début */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-ink-700">Début de période</label>
            <input
              type="date"
              value={periodeDebut}
              onChange={e => { setPeriodeDebut(e.target.value); setPeriodeFin(""); }}
              disabled={!contratId}
              className="w-full border border-line-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-300 outline-none disabled:bg-surface-50 disabled:text-ink-400"
            />
          </div>

          {/* Période fin */}
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-ink-700">Fin de période</label>
            <input
              type="date"
              value={periodeFin}
              min={periodeDebut || undefined}
              onChange={e => setPeriodeFin(e.target.value)}
              disabled={!periodeDebut}
              className="w-full border border-line-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-green-300 outline-none disabled:bg-surface-50 disabled:text-ink-400"
            />
          </div>
        </div>

        {dqeEmpty && (
          <div className="flex items-center gap-2.5 px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
            <span className="font-semibold">Attention :</span> Le DQE de ce contrat est vide. Les lignes CSE seront vides.
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            onClick={handleCreer}
            disabled={!contratId || !periodeDebut || !periodeFin || loading || (contratId && !dqeData)}
            title={contratId && !dqeData ? "Chargement du DQE en cours…" : ""}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-green-600 text-white text-sm font-semibold rounded-xl hover:bg-green-700 disabled:opacity-40 transition-colors"
          >
            {loading ? <><Loader2 size={14} className="animate-spin" /> Création…</> : (contratId && !dqeData ? <><Loader2 size={14} className="animate-spin" /> Chargement DQE…</> : "Créer le dossier")}
          </button>
        </div>
      </div>
    </div>
  );
}
