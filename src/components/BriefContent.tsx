// Pure brief presentation shared by hosted and laptop editions. No auth, Supabase or Worker imports.
import { useState, useEffect, useRef, useMemo } from 'react';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { formatMoney } from '../lib/account-format';
import { servicesArrFloor, foundServiceTriggers } from '../lib/services-value';
import { whitespaceTotalValue } from '../lib/whitespace-total';
import { SELLER } from '../lib/deployment';
import { mergeExecutives } from '../lib/exec-deep-dive';
import { readSectionBrief, SectionBrief } from './SectionBrief';

export type LabelKey =
  | 'section_icp_fit' | 'section_about' | 'section_org_structure'
  | 'section_why_anything' | 'section_why_now' | 'section_why_figma'
  | 'section_whitespace' | 'section_value_pyramid' | 'section_digital_products'
  | 'section_contacts' | 'section_job_signals' | 'section_key_executives'
  | 'section_tech_partners' | 'section_research_deep_dive' | 'section_sources'
  | 'section_proof_points'
  | 'count_objectives' | 'count_triggers' | 'count_products' | 'count_items'
  | 'count_signals' | 'count_contacts' | 'count_found' | 'count_partners'
  | 'count_sources' | 'count_sections'
  | 'callout_strategy' | 'callout_corporate_strategy' | 'callout_macro_forces'
  | 'callout_strongest_angle' | 'callout_entry_point' | 'callout_what_theyre_saying'
  | 'callout_design_infrastructure' | 'callout_design_team' | 'callout_handoff'
  | 'callout_multi_brand' | 'callout_pain_quotes'
  | 'ws_current_arr' | 'ws_total_whitespace' | 'ws_yoy_growth'
  | 'ws_seat_opportunities' | 'ws_dev_mode' | 'ws_dev_mode_seats'
  | 'ws_full_seat_design' | 'ws_designer_seats'
  | 'ws_full_seat_make' | 'ws_pm_make_seats'
  | 'ws_governance_plus' | 'ws_governance_plus_addon' | 'ws_priority'
  | 'ws_enterprise_upgrade' | 'ws_enterprise_tier_upgrade'
  | 'ws_services_opportunities' | 'ws_services_trigger'
  | 'ws_arr_minimum' | 'ws_services_floor' | 'ws_arr_floor_note'
  | 'ws_total_whitespace_footer'
  | 'ws_no_record_heading' | 'ws_no_record_body'
  | 'ws_zero_heading' | 'ws_zero_body'
  | 'ws_unknown_heading' | 'ws_unknown_body'
  | 'ws_licensed_of'
  | 'contact_outreach_context' | 'contact_personal_signal' | 'contact_angle'
  | 'contact_departed' | 'contact_no_email' | 'contact_recommended_first_move'
  | 'presence_high' | 'presence_medium' | 'presence_low' | 'presence_none'
  | 'research_gaps_banner' | 'research_gaps_expand'
  | 'old_schema_warning' | 'download_full_pdf' | 'research_not_available'
  | 'show_all_products'
  | 'nudge_how_was' | 'nudge_rate_it' | 'rate_this_section'
  | 'rate_this_brief' | 'feedback_thanks' | 'feedback_helps'
  | 'icp_suffix'
  | 'age_today' | 'age_stale' | 'age_days_ago' | 'age_days_ago_old'
  | 'source_arrow'
  | 'show_less' | 'read_more'
  | 'fb_icp_fit' | 'fb_about' | 'fb_why_anything' | 'fb_why_now'
  | 'fb_why_figma' | 'fb_whitespace' | 'fb_value_pyramid'
  | 'fb_contact_matrix' | 'fb_research_deep_dive'
  | 'sources_source' | 'sources_source_n'
  | 'footer_linkedin_active'
  | 'objective' | 'objective_n'
  | 'design_team_label' | 'design_handoff_label' | 'design_multibrand_label';

const LABELS: Record<string, Record<LabelKey, string>> = {
  en: {
    section_icp_fit: 'ICP Fit',
    section_about: 'About',
    section_org_structure: 'Organisational Structure',
    section_why_anything: 'Why Anything',
    section_why_now: 'Why Now',
    section_why_figma: `Why ${SELLER}`,
    section_whitespace: 'Whitespace & Opportunity',
    section_value_pyramid: 'Value Pyramid',
    section_digital_products: 'Digital Products',
    section_contacts: 'Who to Contact',
    section_job_signals: 'Job Signals',
    section_key_executives: 'Key Executives',
    section_tech_partners: 'Technology Partnerships',
    section_research_deep_dive: 'Research Deep Dive',
    section_sources: 'Sources',
    section_proof_points: 'Proof Points',

    count_objectives: 'objectives',
    count_triggers: 'triggers',
    count_products: 'products',
    count_items: 'items',
    count_signals: 'signals',
    count_contacts: 'contacts',
    count_found: 'found',
    count_partners: 'partners',
    count_sources: 'sources',
    count_sections: 'sections',

    callout_strategy: 'Strategy',
    callout_corporate_strategy: 'Corporate Strategy',
    callout_macro_forces: 'Macro Forces',
    callout_strongest_angle: 'Strongest Angle',
    callout_entry_point: 'Entry Point',
    callout_what_theyre_saying: "What They're Saying",
    callout_design_infrastructure: 'Design Infrastructure',
    callout_design_team: 'Team',
    callout_handoff: 'Handoff',
    callout_multi_brand: 'Multi-brand',
    callout_pain_quotes: 'Pain Quotes',

    ws_current_arr: 'CURRENT ARR',
    ws_total_whitespace: 'TOTAL WHITESPACE',
    ws_yoy_growth: 'YOY GROWTH',
    ws_seat_opportunities: 'SEAT OPPORTUNITIES',
    ws_dev_mode: 'DEV MODE',
    ws_dev_mode_seats: 'Dev Mode seats',
    ws_full_seat_design: 'FULL SEAT — DESIGN',
    ws_designer_seats: 'Designer seats',
    ws_full_seat_make: 'FULL SEAT — MAKE',
    ws_pm_make_seats: 'PM / Make seats',
    ws_governance_plus: 'GOVERNANCE+',
    ws_governance_plus_addon: 'Governance+ add-on',
    ws_priority: 'Priority',
    ws_enterprise_upgrade: 'ENTERPRISE UPGRADE',
    ws_enterprise_tier_upgrade: 'Enterprise tier upgrade',
    ws_services_opportunities: 'SERVICES OPPORTUNITIES',
    ws_services_trigger: 'SERVICES TRIGGER',
    ws_arr_minimum: 'SERVICES ENGAGEMENT',
    ws_services_floor: 'Services floor',
    ws_arr_floor_note: '25% ARR floor, minimum $125K — one figure for the account, counted once however many triggers fired above.',
    ws_total_whitespace_footer: 'Total Whitespace — seats + Governance+ + services',
    ws_no_record_heading: 'No whitespace record for this account',
    ws_no_record_body: `This account is not in the ${SELLER} whitespace book, so its seat counts, current ARR and opportunity value are unknown — not zero. Nothing here should be read as saying the opportunity is small; it has never been measured. Sizing becomes available once the account is scored.`,
    ws_zero_heading: 'Measured: no open whitespace',
    ws_zero_body: 'This account has a whitespace record, and every opportunity bucket computed to zero — seats fully licensed against the addressable population, no tier upgrade available, and no services trigger fired. This is a measured zero, not missing data.',
    ws_unknown_heading: 'Whitespace could not be resolved',
    ws_unknown_body: 'The whitespace lookup did not complete for this account, so its figures are unavailable rather than zero. This is a data-access problem, not a finding about the account.',
    ws_licensed_of: 'licensed',

    contact_outreach_context: 'Outreach context',
    contact_personal_signal: 'Personal signal',
    contact_angle: 'Angle',
    contact_departed: '\u26A0 Departed',
    contact_no_email: 'No verified email',
    contact_recommended_first_move: 'Recommended First Move',

    presence_high: 'High',
    presence_medium: 'Medium',
    presence_low: 'Low',
    presence_none: 'None',

    research_gaps_banner: 'Research gaps — review before your call',
    research_gaps_expand: 'click to expand',

    old_schema_warning: 'This brief was generated with an earlier pipeline version — some sections may be missing.',
    download_full_pdf: 'Download full PDF',
    research_not_available: 'Research intelligence not available for this run. Re-run with --fresh to populate.',

    show_all_products: 'Show all',

    nudge_how_was: 'How was this brief?',
    nudge_rate_it: 'Rate it \u2192',
    rate_this_section: 'Rate this section:',
    rate_this_brief: 'Rate this brief',
    feedback_thanks: 'Thanks for the feedback',
    feedback_helps: 'Your ratings help improve future briefs.',

    icp_suffix: 'ICP',

    age_today: 'Last run \u00B7 Today',
    age_stale: 'Last run \u00B7 Stale',
    age_days_ago: 'Last run',
    age_days_ago_old: 'd old',

    source_arrow: 'Source',

    show_less: 'Show less',
    read_more: 'Read more',

    fb_icp_fit: 'ICP Fit',
    fb_about: 'About',
    fb_why_anything: 'Why Anything',
    fb_why_now: 'Why Now',
    fb_why_figma: `Why ${SELLER}`,
    fb_whitespace: 'Whitespace & Opportunity',
    fb_value_pyramid: 'Value Pyramid',
    fb_contact_matrix: 'Key Contacts',
    fb_research_deep_dive: 'Research Deep Dive',

    sources_source: 'Source',
    sources_source_n: 'Source',

    footer_linkedin_active: 'LinkedIn active',

    objective: 'Objective',
    objective_n: 'Objective',

    design_team_label: 'Design team',
    design_handoff_label: 'Handoff',
    design_multibrand_label: 'Multi-brand',
  },
  fr: {
    section_icp_fit: 'Ad\u00E9quation ICP',
    section_about: '\u00C0 propos',
    section_org_structure: 'Structure organisationnelle',
    section_why_anything: 'Pourquoi agir',
    section_why_now: 'Pourquoi maintenant',
    section_why_figma: `Pourquoi ${SELLER}`,
    section_whitespace: 'Whitespace & Opportunit\u00E9',
    section_value_pyramid: 'Pyramide de valeur',
    section_digital_products: 'Produits num\u00E9riques',
    section_contacts: 'Qui contacter',
    section_job_signals: 'Signaux d\'emploi',
    section_key_executives: 'Dirigeants cl\u00E9s',
    section_tech_partners: 'Partenariats technologiques',
    section_research_deep_dive: 'Recherche approfondie',
    section_sources: 'Sources',
    section_proof_points: 'Preuves',

    count_objectives: 'objectifs',
    count_triggers: 'd\u00E9clencheurs',
    count_products: 'produits',
    count_items: '\u00E9l\u00E9ments',
    count_signals: 'signaux',
    count_contacts: 'contacts',
    count_found: 'trouv\u00E9s',
    count_partners: 'partenaires',
    count_sources: 'sources',
    count_sections: 'sections',

    callout_strategy: 'Strat\u00E9gie',
    callout_corporate_strategy: 'Strat\u00E9gie d\'entreprise',
    callout_macro_forces: 'Forces macro',
    callout_strongest_angle: 'Angle le plus fort',
    callout_entry_point: 'Point d\'entr\u00E9e',
    callout_what_theyre_saying: 'Ce qu\'ils disent',
    callout_design_infrastructure: 'Infrastructure de design',
    callout_design_team: '\u00C9quipe',
    callout_handoff: 'Handoff',
    callout_multi_brand: 'Multi-marque',
    callout_pain_quotes: 'Citations de pain',

    ws_current_arr: 'ARR ACTUEL',
    ws_total_whitespace: 'WHITESPACE TOTAL',
    ws_yoy_growth: 'CROISSANCE ANNUELLE',
    ws_seat_opportunities: 'OPPORTUNIT\u00C9S DE SI\u00C8GES',
    ws_dev_mode: 'DEV MODE',
    ws_dev_mode_seats: 'Si\u00E8ges Dev Mode',
    ws_full_seat_design: 'SI\u00C8GE COMPLET \u2014 DESIGN',
    ws_designer_seats: 'Si\u00E8ges designers',
    ws_full_seat_make: 'SI\u00C8GE COMPLET \u2014 MAKE',
    ws_pm_make_seats: 'Si\u00E8ges PM / Make',
    ws_governance_plus: 'GOVERNANCE+',
    ws_governance_plus_addon: 'Add-on Governance+',
    ws_priority: 'Priorit\u00E9',
    ws_enterprise_upgrade: 'UPGRADE ENTERPRISE',
    ws_enterprise_tier_upgrade: 'Upgrade tier Enterprise',
    ws_services_opportunities: 'OPPORTUNIT\u00C9S DE SERVICES',
    ws_services_trigger: 'D\u00C9CLENCHEUR DE SERVICES',
    ws_arr_minimum: 'ENGAGEMENT DE SERVICES',
    ws_services_floor: 'Plancher services',
    ws_arr_floor_note: 'Plancher 25% ARR, minimum 125K$ \u2014 un seul montant pour le compte, compt\u00E9 une fois quel que soit le nombre de d\u00E9clencheurs ci-dessus.',
    ws_total_whitespace_footer: 'Whitespace total \u2014 si\u00E8ges + Governance+ + services',
    ws_no_record_heading: 'Aucune fiche whitespace pour ce compte',
    ws_no_record_body: `Ce compte n'est pas r\u00E9pertori\u00E9 dans le whitespace ${SELLER} : ses licences, son ARR actuel et sa valeur d'opportunit\u00E9 sont donc inconnus \u2014 et non nuls. Rien ici ne signifie que l'opportunit\u00E9 est faible ; elle n'a jamais \u00E9t\u00E9 mesur\u00E9e.`,
    ws_zero_heading: 'Mesur\u00E9 : aucun whitespace ouvert',
    ws_zero_body: "Ce compte poss\u00E8de une fiche whitespace et chaque poste d'opportunit\u00E9 est ressorti \u00E0 z\u00E9ro : licences enti\u00E8rement attribu\u00E9es sur la population adressable, aucune mont\u00E9e de gamme disponible, aucun d\u00E9clencheur de services. Un z\u00E9ro mesur\u00E9, non des donn\u00E9es manquantes.",
    ws_unknown_heading: 'Whitespace non r\u00E9solu',
    ws_unknown_body: "La recherche whitespace n'a pas abouti pour ce compte : ses chiffres sont indisponibles plut\u00F4t que nuls.",
    ws_licensed_of: 'sous licence',

    contact_outreach_context: 'Contexte d\'approche',
    contact_personal_signal: 'Signal personnel',
    contact_angle: 'Angle',
    contact_departed: '\u26A0 A quitt\u00E9',
    contact_no_email: 'Aucun email v\u00E9rifi\u00E9',
    contact_recommended_first_move: 'Premier contact recommand\u00E9',

    presence_high: '\u00C9lev\u00E9e',
    presence_medium: 'Moyenne',
    presence_low: 'Faible',
    presence_none: 'Aucune',

    research_gaps_banner: 'Lacunes de recherche \u2014 \u00E0 v\u00E9rifier avant votre appel',
    research_gaps_expand: 'cliquer pour d\u00E9velopper',

    old_schema_warning: 'Ce brief a \u00E9t\u00E9 g\u00E9n\u00E9r\u00E9 avec une version ant\u00E9rieure du pipeline \u2014 certaines sections peuvent manquer.',
    download_full_pdf: 'T\u00E9l\u00E9charger le PDF complet',
    research_not_available: 'Intelligence de recherche non disponible pour cette analyse. Relancer avec --fresh pour g\u00E9n\u00E9rer.',

    show_all_products: 'Afficher les',

    nudge_how_was: 'Comment \u00E9tait ce brief ?',
    nudge_rate_it: 'L\'\u00E9valuer \u2192',
    rate_this_section: '\u00C9valuer cette section :',
    rate_this_brief: '\u00C9valuer ce brief',
    feedback_thanks: 'Merci pour votre retour !',
    feedback_helps: 'Vos \u00E9valuations nous aident \u00E0 nous am\u00E9liorer.',

    icp_suffix: 'ICP',

    age_today: 'Derni\u00E8re analyse \u00B7 Aujourd\'hui',
    age_stale: 'Derni\u00E8re analyse \u00B7 Obsol\u00E8te',
    age_days_ago: 'Derni\u00E8re analyse',
    age_days_ago_old: 'j',

    source_arrow: 'Source',

    show_less: 'R\u00E9duire',
    read_more: 'Lire la suite',

    fb_icp_fit: 'Ad\u00E9quation ICP',
    fb_about: '\u00C0 propos',
    fb_why_anything: 'Pourquoi agir',
    fb_why_now: 'Pourquoi maintenant',
    fb_why_figma: `Pourquoi ${SELLER}`,
    fb_whitespace: 'Whitespace & Opportunit\u00E9',
    fb_value_pyramid: 'Pyramide de valeur',
    fb_contact_matrix: 'Contacts cl\u00E9s',
    fb_research_deep_dive: 'Recherche approfondie',

    sources_source: 'Source',
    sources_source_n: 'Source',

    footer_linkedin_active: 'LinkedIn actif',

    objective: 'Objectif',
    objective_n: 'Objectif',

    design_team_label: '\u00C9quipe design',
    design_handoff_label: 'Handoff',
    design_multibrand_label: 'Multi-marque',
  },
};

export function getLabels(market: string | null | undefined): Record<LabelKey, string> {
  if (market && market !== 'en' && market !== 'auto' && LABELS[market]) {
    return LABELS[market];
  }
  return LABELS.en;
}

// Localised signal category labels for Job Signals chips
const SIGNAL_CATEGORY_LABELS: Record<string, Record<string, string>> = {
  en: {
    figma: 'Figma',
    design_system: 'Design System',
    design_infrastructure: 'Design Infrastructure',
    design_hiring: 'Design Hiring',
    product_velocity: 'Product Velocity',
    design_maturity: 'Design Maturity',
    ai_automation: 'AI / Automation',
    platform_systems: 'Platform / Systems',
    hiring: 'Hiring',
    tooling: 'Tooling',
    ai: 'AI',
    product: 'Product',
    new_build: 'New Build',
    dev_velocity: 'Dev Velocity',
  },
  fr: {
    figma: 'Figma',
    design_system: 'Design System',
    design_infrastructure: 'Infrastructure de design',
    design_hiring: 'Recrutement design',
    product_velocity: 'V\u00E9locit\u00E9 produit',
    design_maturity: 'Maturit\u00E9 design',
    ai_automation: 'IA / Automatisation',
    platform_systems: 'Plateforme / Syst\u00E8mes',
    hiring: 'Recrutement',
    tooling: 'Outillage',
    ai: 'IA',
    product: 'Produit',
    new_build: 'Nouvelle Construction',
    dev_velocity: 'V\u00E9locit\u00E9 Dev',
  },
};

function formatCategoryLocalized(cat: string, market: string | null | undefined): string {
  if (!cat) return '';
  const map = (market && market !== 'en' && market !== 'auto' && SIGNAL_CATEGORY_LABELS[market])
    ? SIGNAL_CATEGORY_LABELS[market]
    : SIGNAL_CATEGORY_LABELS.en;
  const key = cat.toLowerCase().replace(/[\s/]+/g, '_').replace(/[^a-z0-9_]/g, '');
  if (map[key]) return map[key];
  // Fallback: title-case the snake_case
  return cat.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/* ------------------------------------------------------------------ */
/*  Design tokens                                                      */
/* ------------------------------------------------------------------ */

export const FONTS = {
  serif: "'Newsreader', Georgia, serif",
  sans: "'DM Sans', system-ui, sans-serif",
};

export const COLORS = {
  bg: 'var(--brief-bg)',
  border: 'var(--brief-border)',
  borderLight: 'var(--brief-border-light)',
  faint: 'var(--brief-faint)',
  body: 'var(--brief-body)',
  heading: 'var(--brief-heading)',
  secondary: 'var(--brief-secondary)',
  tertiary: 'var(--brief-tertiary)',
  purple: '#7c3aed',
};

const SECTION_ACCENTS: Record<string, string> = {
  icp: '#059669',
  about: '#6366f1',
  whyAnything: '#ca8a04',
  whyNow: '#dc2626',
  whyFigma: '#7c3aed',
  researchDeepDive: '#0891b2',
  valuePyramid: '#059669',
  jobSignals: '#4361ee',
  digitalProducts: '#0891b2',
  contacts: '#059669',
  keyExecutives: '#059669',
  techPartners: '#4361ee',
};

const TRIGGER_COLORS: Record<string, { border: string; text: string }> = {
  BUSINESS:    { border: '#4361ee', text: 'var(--trigger-business-text)' },
  LEADERSHIP:  { border: '#7c3aed', text: 'var(--trigger-leadership-text)' },
  REGULATORY:  { border: '#dc2626', text: 'var(--trigger-regulatory-text)' },
  COMPETITIVE: { border: '#ca8a04', text: 'var(--trigger-competitive-text)' },
  MARKET:      { border: '#ca8a04', text: 'var(--trigger-competitive-text)' },
  PRODUCT:     { border: '#059669', text: 'var(--trigger-product-text)' },
};

const SIGNAL_CATEGORY_COLOURS: Record<string, string> = {
  // Title case
  'Design Infrastructure': '#8b5cf6',
  'Design Hiring':         '#0ea5e9',
  'Product Velocity':      '#10b981',
  'Design Maturity':       '#ca8a04',
  'AI/Automation':         '#ef4444',
  'AI / Automation':       '#ef4444',
  'Platform/Systems':      '#6366f1',
  'Platform / Systems':    '#6366f1',
  // Snake case (as produced by current pipeline)
  'figma':                 '#7c3aed',
  'design_system':         '#8b5cf6',
  'design_infrastructure': '#8b5cf6',
  'design_hiring':         '#0ea5e9',
  'product_velocity':      '#10b981',
  'design_maturity':       '#ca8a04',
  'ai_automation':         '#ef4444',
  'platform_systems':      '#6366f1',
  'hiring':                '#0ea5e9',
  'tooling':               '#7c3aed',
  'ai':                    '#ef4444',
  'product':               '#10b981',
};


const TIER_COLORS: Record<string, { bg: string; text: string }> = {
  eb: { bg: 'var(--badge-green-bg)', text: 'var(--badge-green-text)' },
  EB: { bg: 'var(--badge-green-bg)', text: 'var(--badge-green-text)' },
  champion: { bg: 'var(--badge-blue-bg)', text: 'var(--badge-blue-text)' },
  Champion: { bg: 'var(--badge-blue-bg)', text: 'var(--badge-blue-text)' },
  coach: { bg: 'var(--badge-muted-bg)', text: 'var(--badge-muted-text)' },
  Coach: { bg: 'var(--badge-muted-bg)', text: 'var(--badge-muted-text)' },
};

/* ------------------------------------------------------------------ */
/*  Source filtering                                                    */
/* ------------------------------------------------------------------ */

const NOISE_PATTERNS = [
  /weather/i, /storm/i, /thunder/i, /hail/i, /tornado/i,
  /hurricane/i, /lightning/i, /forecast/i, /meteorolog/i,
  /recall/i, /safety.issue/i, /burn.hazard/i, /cpsc\.gov/i,
  /shares.gap/i, /gap.down/i, /gap.up/i, /instant.alert/i,
  /marketbeat\.com/i,
  /annual.general.meeting/i, /notice.convening/i, /agm/i,
];

const isNoisySource = (url: string, title?: string) => {
  const combined = `${url} ${title || ''}`;
  return NOISE_PATTERNS.some(p => p.test(combined));
};

/* ------------------------------------------------------------------ */
/*  Shared components: Section, ItemChevron, Trunc, DataRow            */
/* ------------------------------------------------------------------ */

function activateDisclosure(event: React.KeyboardEvent<HTMLElement>, toggle: () => void) {
  if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  toggle();
}

export function Section({
  title, accent, badge, count, defaultOpen = false, children, feedbackNode, market,
}: {
  title: string;
  accent: string;
  badge?: React.ReactNode;
  count?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  feedbackNode?: React.ReactNode;
  market?: string | null;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const L = getLabels(market);
  return (
    <div style={{ marginBottom: 8 }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 12,
          width: '100%', textAlign: 'left',
          padding: '12px 0', cursor: 'pointer', userSelect: 'none',
          background: 'transparent',
          borderRadius: 0,
          border: 'none',
          borderBottom: `1px solid ${COLORS.border}`,
          borderLeft: `4px solid ${accent}`,
          paddingLeft: 14,
        }}
      >
        <span style={{
          fontFamily: FONTS.serif, fontSize: 19, fontWeight: 500,
          color: COLORS.heading, flex: 1,
        }}>
          {title}
        </span>
        {badge}
        {count && (
          <span style={{
            fontSize: 12, color: COLORS.tertiary,
            padding: '3px 10px', background: 'var(--brief-surface)',
            borderRadius: 20, fontFamily: FONTS.sans,
          }}>
            {count}
          </span>
        )}
        <ChevronDown size={16} style={{
          color: COLORS.faint,
          transform: open ? 'rotate(180deg)' : 'none',
          transition: 'transform 0.18s', flexShrink: 0,
        }} />
      </button>
      {open && (
        <div style={{ padding: '12px 18px 16px', background: 'transparent' }}>
          {children}
          {feedbackNode && (
            <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center', gap: 8, marginTop: 12 }}>
              <span style={{ fontSize: 12, color: COLORS.faint, fontFamily: 'DM Sans, sans-serif' }}>{L.rate_this_section}</span>
              {feedbackNode}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ItemChevron({ open }: {
  open: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      style={{
        width: 22, height: 22, borderRadius: 5,
        background: open ? 'var(--badge-indigo-bg)' : 'var(--brief-surface)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', flexShrink: 0,
        transition: 'background 0.15s',
      }}
    >
      <svg width="10" height="10" viewBox="0 0 10 10" style={{
        transform: open ? 'rotate(180deg)' : 'none',
        transition: 'transform 0.18s',
      }}>
        <path d="M2 3.5L5 6.5L8 3.5" stroke={open ? '#4361ee' : '#78716c'} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function Trunc({
  children, lines = 2, expanded, onToggle,
}: {
  children: React.ReactNode;
  lines?: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [needsTrunc, setNeedsTrunc] = useState(false);

  useEffect(() => {
    if (contentRef.current) {
      const lineHeight = parseFloat(getComputedStyle(contentRef.current).lineHeight) || 20;
      setNeedsTrunc(contentRef.current.scrollHeight > lineHeight * lines + 4);
    }
  }, [children, lines]);

  return (
    <div>
      <div style={{ position: 'relative', overflow: 'hidden' }}>
        <div
          ref={contentRef}
          style={{
            maxHeight: expanded || !needsTrunc ? 'none' : `${lines * 1.65}em`,
            overflow: 'hidden',
            lineHeight: 1.65,
          }}
        >
          {children}
        </div>
        {!expanded && needsTrunc && (
          <div style={{
            position: 'absolute', bottom: 0, left: 0, right: 0, height: '2em',
            background: `linear-gradient(transparent, ${COLORS.bg})`,
          }} />
        )}
      </div>
      {needsTrunc && (
        <button
          onClick={onToggle}
          style={{
            fontSize: 13, color: COLORS.purple, background: 'none',
            border: 'none', cursor: 'pointer', padding: '4px 0',
            fontFamily: FONTS.sans, fontWeight: 500,
          }}
        >
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}
    </div>
  );
}

function DataRow({
  accent, title, subtitle, children,
}: {
  accent: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{
      display: 'flex', flexWrap: 'wrap', gap: 16, padding: '14px 0',
      borderBottom: `1px solid ${COLORS.borderLight}`,
      borderLeft: `3px solid ${accent}`,
      paddingLeft: 14,
    }}>
      <div style={{ flex: '0 1 180px', minWidth: 0, overflowWrap: 'anywhere' }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: COLORS.heading, fontFamily: FONTS.sans }}>{title}</div>
        {subtitle && <div style={{ fontSize: 13, color: COLORS.tertiary, fontFamily: FONTS.sans, marginTop: 2 }}>{subtitle}</div>}
      </div>
      <div style={{ flex: '1 1 220px', minWidth: 0, overflowWrap: 'anywhere', fontSize: 16, color: COLORS.secondary, lineHeight: 1.65, fontFamily: FONTS.sans }}>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Utility: inline markdown + cited prose                             */
/* ------------------------------------------------------------------ */

interface ResolvedCitation {
  n: number;
  src: any;
}

interface DeepDiveCitationResolver {
  byUrl: (url: string, label?: string) => ResolvedCitation;
  byNumber: (n: number) => ResolvedCitation;
}

function normalizeCitationUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    for (const key of [...u.searchParams.keys()]) {
      if (key.toLowerCase().startsWith('utm_')) u.searchParams.delete(key);
    }
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '') || '/';
    const search = u.searchParams.toString();
    return `${host}${path}${search ? `?${search}` : ''}`;
  } catch {
    return rawUrl.trim().replace(/\/+$/, '').toLowerCase();
  }
}

const MD_LINK_URL_SRC = 'https?:\\/\\/(?:[^\\s()]|\\([^\\s()]*\\))+';
const MD_LINK_SRC = `\\[([^\\]]+)\\]\\((${MD_LINK_URL_SRC})\\)`;
const MD_LINK_NC_SRC = `\\[[^\\]]+\\]\\(${MD_LINK_URL_SRC}\\)`;

function buildDeepDiveCitations(
  cleanIntel: string,
  sources?: any[],
  intelSources?: any[],
): DeepDiveCitationResolver {
  const urlMap = new Map<string, ResolvedCitation>();
  const numMap = new Map<number, any>();
  let maxNum = 0;

  for (let idx = 0; idx < (sources?.length || 0); idx++) {
    const s = sources![idx];
    const n = typeof s === 'object' && typeof s?.citation_number === 'number' ? s.citation_number : idx + 1;
    if (n > maxNum) maxNum = n;
    if (!numMap.has(n)) numMap.set(n, s);
    const url = typeof s === 'string' ? s : (s?.url || s?.source || '');
    if (url && url.startsWith('http')) {
      const key = normalizeCitationUrl(url);
      if (!urlMap.has(key)) urlMap.set(key, { n, src: s });
    }
  }

  const intelMetaMap = new Map<string, any>();
  for (const s of intelSources || []) {
    const url = typeof s === 'string' ? s : (s?.url || '');
    if (url && url.startsWith('http')) {
      const key = normalizeCitationUrl(url);
      if (!intelMetaMap.has(key)) intelMetaMap.set(key, s);
    }
  }

  const withLinkFragment = (existing: ResolvedCitation, rawUrl: string): ResolvedCitation => {
    try {
      const incoming = new URL(rawUrl);
      const baseUrl = typeof existing.src === 'string' ? existing.src : (existing.src?.url || '');
      if (!baseUrl) return existing;
      const target = new URL(baseUrl);
      if (target.hash === incoming.hash) return existing;
      target.hash = incoming.hash;
      const updatedUrl = target.toString();
      return {
        n: existing.n,
        src: typeof existing.src === 'string' ? updatedUrl : { ...existing.src, url: updatedUrl },
      };
    } catch {
      return existing;
    }
  };

  const registerUrl = (rawUrl: string, label?: string): ResolvedCitation => {
    const key = normalizeCitationUrl(rawUrl);
    const existing = urlMap.get(key);
    if (existing) return withLinkFragment(existing, rawUrl);
    const meta = intelMetaMap.get(key);
    let hostname = rawUrl;
    try { hostname = new URL(rawUrl).hostname.replace(/^www\./, ''); } catch {}
    const title = (typeof meta === 'object' && meta?.title) || (label && label.trim()) || hostname;
    const n = ++maxNum;
    const src = {
      citation_number: n,
      url: rawUrl,
      source: title,
      title,
      ...(typeof meta === 'object' && meta?.published_date ? { published_date: meta.published_date } : {}),
    };
    const entry = { n, src };
    urlMap.set(key, entry);
    return entry;
  };

  // Pre-scan in document order so citation numbers are deterministic regardless of section open state
  const scanRx = new RegExp(`\\[SOURCE:\\s*(https?:\\/\\/[^\\]]+)\\]|${MD_LINK_SRC}`, 'g');
  let m: RegExpExecArray | null;
  while ((m = scanRx.exec(cleanIntel)) !== null) {
    if (m[1]) registerUrl(m[1]);
    else if (m[3]) registerUrl(m[3], m[2]);
  }

  return {
    byUrl: (url: string, label?: string) => registerUrl(url, label),
    byNumber: (n: number) => ({ n, src: numMap.get(n) ?? sources?.[n - 1] }),
  };
}

function CitationBadge({ n, src, onCitationClick }: {
  n: number;
  src?: any;
  onCitationClick?: (index: number, source: any, event: React.MouseEvent) => void;
}) {
  const url = src ? (typeof src === 'string' ? src : (src?.url || src?.source || '')) : '';
  if (url && url.startsWith('http') && onCitationClick && src) {
    return (
      <sup>
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => { e.stopPropagation(); onCitationClick(n - 1, src, e); }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onCitationClick(n - 1, src, e as unknown as React.MouseEvent);
            }
          }}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            minWidth: 18, height: 18, padding: '0 3px', boxSizing: 'border-box',
            borderRadius: 4,
            background: '#EEEDFE', color: '#534AB7',
            fontSize: 11, fontWeight: 500, cursor: 'pointer',
            border: '0.5px solid #AFA9EC',
            verticalAlign: 'middle', margin: '0 1px',
            fontFamily: 'DM Sans, sans-serif', lineHeight: 1,
          }}
        >
          {n}
        </span>
      </sup>
    );
  }
  if (url && url.startsWith('http')) {
    return (
      <sup>
        <a href={url} target="_blank" rel="noopener noreferrer"
          style={{ color: COLORS.purple, textDecoration: 'none', cursor: 'pointer' }}>
          [{n}]
        </a>
      </sup>
    );
  }
  return <sup style={{ color: COLORS.faint }}>[{n}]</sup>;
}

function IntelInline({ text, citations, onCitationClick }: {
  text: string;
  citations?: DeepDiveCitationResolver;
  onCitationClick?: (index: number, source: any, event: React.MouseEvent) => void;
}) {
  const parts: React.ReactNode[] = [];
  let key = 0;

  const tokenRx = new RegExp(
    `\\*\\*(?<bold>[^*]+)\\*\\*` +
    `|\\(\\s*(?<parenLinks>${MD_LINK_NC_SRC}(?:\\s*[,;]\\s*${MD_LINK_NC_SRC})*)\\s*\\)` +
    `|\\[(?<linkLabel>[^\\]]+)\\]\\((?<linkUrl>${MD_LINK_URL_SRC})\\)` +
    `|\\[SOURCE:\\s*(?<sourceUrl>https?:\\/\\/[^\\]]+)\\]` +
    `|\\[(?<citeNum>\\d+)\\]`,
    'g',
  );
  const linkPairRx = new RegExp(MD_LINK_SRC, 'g');

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRx.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<span key={key++}>{text.slice(lastIndex, match.index)}</span>);
    }

    const g = match.groups || {};
    if (g.bold !== undefined) {
      parts.push(<strong key={key++} style={{ color: COLORS.body }}>{g.bold}</strong>);
    } else if (g.parenLinks !== undefined) {
      const seen = new Set<string>();
      linkPairRx.lastIndex = 0;
      let lm: RegExpExecArray | null;
      while ((lm = linkPairRx.exec(g.parenLinks)) !== null) {
        const label = lm[1];
        const url = lm[2];
        if (citations) {
          const resolved = citations.byUrl(url, label);
          const resolvedUrl = typeof resolved.src === 'string' ? resolved.src : (resolved.src?.url || '');
          const dedupeKey = `${resolved.n}|${resolvedUrl}`;
          if (!seen.has(dedupeKey)) {
            seen.add(dedupeKey);
            parts.push(<CitationBadge key={key++} n={resolved.n} src={resolved.src} onCitationClick={onCitationClick} />);
          }
        } else {
          parts.push(
            <a key={key++} href={url} target="_blank" rel="noopener noreferrer"
              style={{ fontSize: 11, color: COLORS.purple, textDecoration: 'none' }}>
              [{label}]
            </a>
          );
        }
      }
    } else if (g.linkUrl !== undefined) {
      const label = g.linkLabel;
      const url = g.linkUrl;
      if (citations) {
        const resolved = citations.byUrl(url, label);
        parts.push(<CitationBadge key={key++} n={resolved.n} src={resolved.src} onCitationClick={onCitationClick} />);
      } else {
        parts.push(
          <a key={key++} href={url} target="_blank" rel="noopener noreferrer"
            style={{ fontSize: 11, color: COLORS.purple, textDecoration: 'none' }}>
            [{label}]
          </a>
        );
      }
    } else if (g.sourceUrl !== undefined) {
      const url = g.sourceUrl;
      if (citations) {
        const resolved = citations.byUrl(url);
        parts.push(<CitationBadge key={key++} n={resolved.n} src={resolved.src} onCitationClick={onCitationClick} />);
      } else {
        let hostname = url;
        try { hostname = new URL(url).hostname; } catch {}
        parts.push(
          <a key={key++} href={url} target="_blank" rel="noopener noreferrer"
            style={{ fontSize: 11, color: COLORS.purple, textDecoration: 'none' }}>
            [{hostname}]
          </a>
        );
      }
    } else if (g.citeNum !== undefined) {
      const n = parseInt(g.citeNum, 10);
      if (citations) {
        const resolved = citations.byNumber(n);
        parts.push(<CitationBadge key={key++} n={resolved.n} src={resolved.src} onCitationClick={onCitationClick} />);
      } else {
        parts.push(<sup key={key++} style={{ color: COLORS.faint }}>[{n}]</sup>);
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push(<span key={key++}>{text.slice(lastIndex)}</span>);
  }

  return <>{parts}</>;
}

/* ------------------------------------------------------------------ */
/*  Chat message markdown (inline + block)                             */
/* ------------------------------------------------------------------ */

function ChatInline({ text }: { text: string }) {
  const processed = text.replace(/(^|[^-])--([^-]|$)/g, '$1\u2014$2');
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*(.+?)\*\*|`([^`]+)`|\*(\S[^*]*?\S|\S)\*)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(processed)) !== null) {
    if (match.index > lastIndex) {
      parts.push(<span key={key++}>{processed.slice(lastIndex, match.index)}</span>);
    }
    if (match[2]) {
      parts.push(<strong key={key++}>{match[2]}</strong>);
    } else if (match[3]) {
      parts.push(
        <code key={key++} style={{
          background: 'rgba(0,0,0,0.06)', borderRadius: 3,
          padding: '1px 4px', fontSize: '0.9em',
        }}>{match[3]}</code>
      );
    } else if (match[4]) {
      parts.push(<em key={key++}>{match[4]}</em>);
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < processed.length) {
    parts.push(<span key={key++}>{processed.slice(lastIndex)}</span>);
  }

  return <>{parts}</>;
}

export function ChatMarkdown({ text }: { text: string }) {
  if (!text) return null;

  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let key = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      elements.push(
        <pre key={key++} style={{
          background: 'rgba(0,0,0,0.04)', borderRadius: 6, padding: '8px 10px',
          fontSize: 12, overflowX: 'auto', margin: '4px 0',
          whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        }}>
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,3})\s+(.+)/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const fontSize = level === 1 ? 15 : level === 2 ? 14 : 13;
      elements.push(
        <div key={key++} style={{ fontWeight: 600, fontSize, marginTop: 8, marginBottom: 2 }}>
          <ChatInline text={headingMatch[2]} />
        </div>
      );
      i++;
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(line.trim())) {
      elements.push(
        <hr key={key++} style={{ border: 'none', borderTop: `1px solid ${COLORS.border}`, margin: '8px 0' }} />
      );
      i++;
      continue;
    }

    // Bullet list
    if (/^\s*[-*]\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s/, ''));
        i++;
      }
      elements.push(
        <ul key={key++} style={{ margin: '4px 0', paddingLeft: 20 }}>
          {items.map((item, j) => <li key={j} style={{ marginBottom: 2 }}><ChatInline text={item} /></li>)}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\s*\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s/, ''));
        i++;
      }
      elements.push(
        <ol key={key++} style={{ margin: '4px 0', paddingLeft: 20 }}>
          {items.map((item, j) => <li key={j} style={{ marginBottom: 2 }}><ChatInline text={item} /></li>)}
        </ol>
      );
      continue;
    }

    // Empty line → spacing
    if (line.trim() === '') {
      elements.push(<div key={key++} style={{ height: 6 }} />);
      i++;
      continue;
    }

    // Regular text
    elements.push(
      <div key={key++}><ChatInline text={line} /></div>
    );
    i++;
  }

  return <>{elements}</>;
}

function CitedProse({ text, sources, style, onCitationClick }: {
  text: string | undefined | null;
  sources?: any[];
  style?: React.CSSProperties;
  onCitationClick?: (index: number, source: any, event: React.MouseEvent) => void;
}) {
  if (!text) return null;

  // Strip [SOURCE: url] patterns (these come from distilled intel and should not render as raw text)
  const cleanText = text.replace(/\s*\[SOURCE:\s*https?:\/\/[^\]]+\]/gi, '');

  // Split on [N] citation markers *and* the whitespace attribution marker. The
  // latter is a literal string rather than a footnote number: whitespace figures
  // come from Figma's internal whitespace model, not from a citable web source,
  // and the underlying data vendor is deliberately not named (pipeline:
  // src/utils/whitespace-attribution.mjs). Render it as a quiet inline label.
  const parts: React.ReactNode[] = [];
  const regex = /\[(\d+)\]|\[(?:Figma\s+)?internal\s+whitespace\s+analysis\]/gi;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = regex.exec(cleanText)) !== null) {
    // Text before this citation
    if (match.index > lastIndex) {
      parts.push(cleanText.slice(lastIndex, match.index));
    }
    if (match[1] === undefined) {
      parts.push(
        <span key={key++} style={{ color: COLORS.faint, fontSize: '0.72em', whiteSpace: 'nowrap' }}>
          [{SELLER} internal whitespace analysis]
        </span>
      );
      lastIndex = match.index + match[0].length;
      continue;
    }
    const n = parseInt(match[1], 10);
    // Look up by citation_number first (new pipeline), fall back to array index (legacy)
    const src = sources?.find((s: any) => s.citation_number === n) ?? sources?.[n - 1];
    parts.push(<CitationBadge key={key++} n={n} src={src} onCitationClick={onCitationClick} />);
    lastIndex = match.index + match[0].length;
  }

  // Remaining text after last citation
  if (lastIndex < cleanText.length) {
    parts.push(cleanText.slice(lastIndex));
  }

  return (
    <p style={{
      fontSize: 17, lineHeight: 1.75, color: COLORS.body,
      fontFamily: FONTS.sans, margin: 0, fontWeight: 400,
      ...style,
    }}>
      {parts}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/*  Citation snippet extraction                                        */
/* ------------------------------------------------------------------ */

function extractSnippet(distilledIntel: string | null | undefined, sourceUrl: string, singleClaim = false): string | null {
  if (!distilledIntel || !sourceUrl) return null;

  // distilled_intel uses [SOURCE: <url>] tags before each factual claim
  const tag = `[SOURCE: ${sourceUrl}]`;
  const tagIdx = distilledIntel.indexOf(tag);
  if (tagIdx === -1) {
    // Try matching just the domain+path (some URLs may differ slightly)
    try {
      const parsed = new URL(sourceUrl);
      const shortUrl = parsed.hostname + parsed.pathname.replace(/\/$/, '');
      const shortIdx = distilledIntel.indexOf(shortUrl);
      if (shortIdx === -1) return null;
      // Find the [SOURCE: ...] tag that contains this URL
      const tagStart = distilledIntel.lastIndexOf('[SOURCE:', shortIdx);
      if (tagStart === -1) return null;
      const tagEnd = distilledIntel.indexOf(']', tagStart);
      if (tagEnd === -1 || tagEnd < shortIdx) return null;
      return extractAroundTag(distilledIntel, tagEnd + 1, singleClaim);
    } catch {
      return null;
    }
  }

  return extractAroundTag(distilledIntel, tagIdx + tag.length, singleClaim);
}

function extractAroundTag(text: string, tagEnd: number, singleClaim: boolean): string | null {
  // Grab the content after the tag until the next [SOURCE:] or section heading or 300 chars
  const raw = text.slice(tagEnd);
  if (singleClaim && /^[ \t]*\r?\n\s*(?:[-*+•]|\d+\.)\s/u.test(raw)) return null;
  const afterTag = raw.trimStart();
  const nextTag = afterTag.search(singleClaim ? /\[SOURCE:|\r?\n/m : /\[SOURCE:|^##\s/m);
  const chunk = nextTag >= 0 ? afterTag.slice(0, nextTag) : afterTag.slice(0, 400);

  // Split into sentences and take 2-3
  const sentences = chunk.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 10);
  const snippet = sentences.slice(0, 3).join(' ').trim();

  // Clean up markdown artifacts
  return snippet
    .replace(/\[SOURCE:[^\]]*\]/g, '')
    .replace(/^[-•*]\s*/, '')
    .replace(/\*\*/g, '')
    .trim() || null;
}

/* ------------------------------------------------------------------ */
/*  Citation tooltip + modal                                           */
/* ------------------------------------------------------------------ */

function CitationTooltip({ tooltip }: {
  tooltip: { source: any; index: number; x: number; y: number; snippet?: string | null };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const source = tooltip.source;
  const url = typeof source === 'string' ? source : (source?.url || source?.source || '');
  let domain: string | null = null;
  try { domain = url ? new URL(url).hostname.replace('www.', '') : null; } catch {}
  const title = source?.title || source?.source || source?.what_it_provided || 'Source';
  const snippet = tooltip.snippet;
  const fallbackSummary = source?.snippet || source?.description || source?.what_it_provided || null;
  const displayText = snippet || fallbackSummary;

  // Position above badge by default, fall back to below if near top
  const popoverHeight = 200; // approximate
  const posAbove = tooltip.y - popoverHeight - 8;
  const useAbove = posAbove > 10;
  const width = Math.min(320, window.innerWidth - 32);

  return (
    <div
      ref={ref}
      style={{
        position: 'fixed',
        left: Math.max(16, Math.min(tooltip.x, window.innerWidth - width - 16)),
        top: useAbove ? posAbove : tooltip.y + 8,
        width,
        overflowWrap: 'anywhere',
        background: 'var(--brief-card)',
        border: `1px solid ${COLORS.border}`,
        borderRadius: 6,
        padding: '14px 16px',
        zIndex: 1000,
        boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
        fontFamily: 'DM Sans, sans-serif',
      }}
      onClick={e => e.stopPropagation()}
    >
      {domain && (
        <div style={{ fontSize: 11, color: COLORS.tertiary, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#7F77DD', flexShrink: 0 }} />
          {domain} · Source [{tooltip.index + 1}]
        </div>
      )}
      <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.body, marginBottom: 8, lineHeight: 1.4 }}>
        {title.length > 80 ? title.slice(0, 80) + '…' : title}
      </div>
      {snippet ? (
        <div style={{ fontSize: 13, color: COLORS.secondary, lineHeight: 1.55, marginBottom: 12, fontStyle: 'italic' }}>
          {snippet.length > 280 ? snippet.slice(0, 280) + '…' : snippet}
        </div>
      ) : displayText && displayText !== title && displayText !== 'Research source' ? (
        <div style={{ fontSize: 13, color: COLORS.secondary, lineHeight: 1.5, marginBottom: 12 }}>
          {displayText.length > 200 ? displayText.slice(0, 200) + '…' : displayText}
        </div>
      ) : (
        <div style={{ fontSize: 12, color: COLORS.faint, lineHeight: 1.5, marginBottom: 12, fontStyle: 'italic' }}>
          No preview available
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTop: '1px solid #e5e0d8' }}>
        <div style={{ fontSize: 11, color: COLORS.faint }}>
          {source?.published_date || source?.date || ''}
        </div>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: 12, color: COLORS.purple, fontWeight: 500, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 4,
              background: 'rgba(124,58,237,0.08)', border: 'none',
              borderRadius: 8, padding: '5px 10px',
              textDecoration: 'none',
            }}
          >
            View source ↗
          </a>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Intel markdown renderer (for Research Deep Dive)                   */
/* ------------------------------------------------------------------ */

type TableAlign = 'left' | 'center' | 'right';

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '');
  const cells: string[] = [];
  let current = '';
  for (let idx = 0; idx < inner.length; idx++) {
    const ch = inner[idx];
    if (ch === '\\' && inner[idx + 1] === '|') {
      current += '|';
      idx++;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function parseMarkdownTableSeparator(line: string, expectedCols: number): TableAlign[] | null {
  if (!line.includes('|')) return null;
  const cells = splitMarkdownTableRow(line);
  if (cells.length !== expectedCols || cells.length < 2) return null;
  const aligns: TableAlign[] = [];
  for (const cell of cells) {
    if (!/^:?-{1,}:?$/.test(cell)) return null;
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    aligns.push(left && right ? 'center' : right ? 'right' : 'left');
  }
  return aligns;
}

function IntelMarkdown({ text, citations, onCitationClick }: {
  text: string;
  citations?: DeepDiveCitationResolver;
  onCitationClick?: (index: number, source: any, event: React.MouseEvent) => void;
}) {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith('## ') && !line.startsWith('### ')) {
      elements.push(
        <div key={i} style={{
          fontSize: 16, fontWeight: 700, color: COLORS.body,
          textTransform: 'uppercase', letterSpacing: '0.04em',
          marginTop: elements.length > 0 ? 20 : 0, marginBottom: 8,
          fontFamily: FONTS.sans,
        }}>
          {line.replace(/^## /, '')}
        </div>
      );
      i++;
      continue;
    }

    if (line.startsWith('### ')) {
      elements.push(
        <div key={i} style={{
          fontSize: 15, fontWeight: 600, color: COLORS.body,
          textTransform: 'uppercase', letterSpacing: '0.03em',
          marginTop: elements.length > 0 ? 16 : 0, marginBottom: 6,
          fontFamily: FONTS.sans,
        }}>
          {line.replace(/^### /, '')}
        </div>
      );
      i++;
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length) {
      const headerCells = splitMarkdownTableRow(line);
      const alignments = headerCells.length >= 2
        ? parseMarkdownTableSeparator(lines[i + 1], headerCells.length)
        : null;
      if (alignments) {
        const startIdx = i;
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length) {
          const rowLine = lines[i];
          const trimmed = rowLine.trim();
          if (!trimmed || !trimmed.includes('|') || /^(?:##|###|>|-{3,}\s*$|[-*•]\s|\[SOURCE:)/.test(trimmed)) break;
          const cells = splitMarkdownTableRow(rowLine);
          if (cells.length < headerCells.length) {
            while (cells.length < headerCells.length) cells.push('');
          }
          bodyRows.push(cells.slice(0, headerCells.length));
          i++;
        }
        elements.push(
          <div key={`tbl-${startIdx}`} style={{
            overflowX: 'auto',
            margin: '10px 0 14px',
            border: `1px solid ${COLORS.border}`,
            borderRadius: 6,
          }}>
            <table style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontFamily: FONTS.sans,
              fontSize: 14,
              lineHeight: 1.5,
            }}>
              <thead>
                <tr style={{
                  background: 'var(--brief-surface)',
                  borderBottom: `1px solid ${COLORS.border}`,
                }}>
                  {headerCells.map((cell, colIdx) => (
                    <th key={colIdx} style={{
                      padding: '8px 12px',
                      textAlign: alignments[colIdx] || 'left',
                      fontWeight: 600,
                      fontSize: 12,
                      letterSpacing: '0.03em',
                      textTransform: 'uppercase',
                      color: COLORS.heading,
                      verticalAlign: 'bottom',
                    }}>
                      <IntelInline text={cell} citations={citations} onCitationClick={onCitationClick} />
                    </th>
                  ))}
                </tr>
              </thead>
              {bodyRows.length > 0 && (
                <tbody>
                  {bodyRows.map((row, rowIdx) => (
                    <tr key={rowIdx} style={{
                      borderBottom: rowIdx < bodyRows.length - 1 ? `1px solid ${COLORS.borderLight}` : undefined,
                    }}>
                      {row.map((cell, colIdx) => (
                        <td key={colIdx} style={{
                          padding: '8px 12px',
                          textAlign: alignments[colIdx] || 'left',
                          color: COLORS.secondary,
                          verticalAlign: 'top',
                        }}>
                          <IntelInline text={cell} citations={citations} onCitationClick={onCitationClick} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
          </div>
        );
        continue;
      }
    }

    if (/^>\s*\*"/.test(line)) {
      const prevLine = i > 0 ? lines[i - 1] : '';
      const srcMatch = prevLine.match(/\[SOURCE:\s*(https?:\/\/[^\]]+)\]/);
      const quoteText = line.replace(/^>\s*\*"?/, '').replace(/"?\*\s*$/, '').trim();
      elements.push(
        <div key={i} style={{
          borderLeft: `3px solid ${COLORS.purple}`,
          padding: '10px 14px', margin: '8px 0',
          borderRadius: '0 6px 6px 0',
        }}>
          <div style={{ fontStyle: 'italic', fontSize: 16, color: COLORS.body, lineHeight: 1.6, fontFamily: FONTS.serif }}>
            &ldquo;{quoteText}&rdquo;
          </div>
          {srcMatch && (
            <a href={srcMatch[1]} target="_blank" rel="noopener noreferrer"
              style={{ fontSize: 11, color: COLORS.tertiary, marginTop: 6, display: 'block', textDecoration: 'none' }}>
              {new URL(srcMatch[1]).hostname} &rarr;
            </a>
          )}
        </div>
      );
      i++;
      continue;
    }

    const sourceMatch = line.match(/^\[SOURCE:\s*(https?:\/\/[^\]]+)\]\s*(.*)/);
    if (sourceMatch) {
      const url = sourceMatch[1];
      const rest = sourceMatch[2].trim();
      if (i + 1 < lines.length && /^>\s*\*"/.test(lines[i + 1])) { i++; continue; }
      if (citations) {
        const resolved = citations.byUrl(url);
        elements.push(
          <div key={i} style={{ marginBottom: 4, fontSize: 16, color: COLORS.secondary }}>
            {rest && <IntelInline text={rest} citations={citations} onCitationClick={onCitationClick} />}
            {rest ? ' ' : null}
            <CitationBadge n={resolved.n} src={resolved.src} onCitationClick={onCitationClick} />
          </div>
        );
      } else {
        let hostname = url;
        try { hostname = new URL(url).hostname; } catch {}
        elements.push(
          <div key={i} style={{ marginBottom: 4 }}>
            <a href={url} target="_blank" rel="noopener noreferrer"
              style={{ fontSize: 11, color: COLORS.purple, textDecoration: 'none', marginRight: 6 }}>
              [{hostname}]
            </a>
            {rest && <IntelInline text={rest} />}
          </div>
        );
      }
      i++;
      continue;
    }

    if (line.includes('[SOURCE:') && !line.startsWith('[SOURCE:')) {
      elements.push(<div key={i} style={{ marginBottom: 4 }}><IntelInline text={line} citations={citations} onCitationClick={onCitationClick} /></div>);
      i++;
      continue;
    }

    if (line.trim() === '') { i++; continue; }

    if (/^\s*[-\u2022]\s/.test(line)) {
      const bullets: string[] = [];
      while (i < lines.length && /^\s*[-\u2022]\s/.test(lines[i])) {
        bullets.push(lines[i].replace(/^\s*[-\u2022]\s*/, ''));
        i++;
      }
      elements.push(
        <ul key={`ul-${i}`} style={{ paddingLeft: 20, margin: '4px 0' }}>
          {bullets.map((b, j) => (
            <li key={j} style={{ marginBottom: 2, fontSize: 16, color: COLORS.secondary }}><IntelInline text={b} citations={citations} onCitationClick={onCitationClick} /></li>
          ))}
        </ul>
      );
      continue;
    }

    elements.push(<div key={i} style={{ marginBottom: 4, fontSize: 16, color: COLORS.secondary }}><IntelInline text={line} citations={citations} onCitationClick={onCitationClick} /></div>);
    i++;
  }

  return <>{elements}</>;
}

/* ------------------------------------------------------------------ */
/*  Badges                                                             */
/* ------------------------------------------------------------------ */

const ICP_SCORE_LABELS: Record<string, Record<string, string>> = {
  en: { Strong: 'Strong', Moderate: 'Moderate', Weak: 'Weak' },
  fr: { Strong: 'Fort', Moderate: 'Mod\u00E9r\u00E9', Weak: 'Faible' },
};

export function IcpBadge({ score, size = 'normal', market }: { score: string | undefined; size?: 'normal' | 'small'; market?: string | null }) {
  if (!score) return null;
  const isStrong = score === 'Strong';
  const isModerate = score === 'Moderate';
  const useFr = market === 'fr';
  const scoreLabel = (useFr ? ICP_SCORE_LABELS.fr : ICP_SCORE_LABELS.en)[score] || score;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: size === 'small' ? '2px 8px' : '4px 12px',
      borderRadius: 4, fontFamily: FONTS.sans,
      fontSize: size === 'small' ? 10 : 11,
      fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase',
      background: isStrong ? '#ecfdf5' : isModerate ? '#fefce8' : '#fef2f2',
      color: isStrong ? '#065f46' : isModerate ? '#854d0e' : '#991b1b',
    }}>
      {useFr ? `ICP ${scoreLabel}` : `${scoreLabel} ICP`}
    </span>
  );
}

export function TierBadge({ tier }: { tier: string }) {
  const c = TIER_COLORS[tier] || TIER_COLORS.coach;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
      borderRadius: 4, fontSize: 10, fontWeight: 700,
      background: c.bg, color: c.text,
      textTransform: 'uppercase', letterSpacing: '0.04em',
      fontFamily: FONTS.sans,
    }}>
      {tier}
    </span>
  );
}

export function AgeBadge({ createdAt, market }: { createdAt: string | undefined; market?: string | null }) {
  if (!createdAt) return null;
  const days = Math.floor((Date.now() - new Date(createdAt).getTime()) / 86400000);
  const L = getLabels(market);
  const dayAgo = market === 'fr' ? 'j' : 'd ago';
  if (days < 1) {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
        borderRadius: 4, fontSize: 11, fontWeight: 500, fontFamily: FONTS.sans,
        background: 'var(--badge-green-bg)', color: 'var(--badge-green-text)',
      }}>{L.age_today}</span>
    );
  }
  if (days > 90) {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
        borderRadius: 4, fontSize: 11, fontWeight: 500, fontFamily: FONTS.sans,
        background: 'var(--badge-red-bg)', color: 'var(--badge-red-text)',
      }}>{L.age_stale} {'\u2014'} {days}{market === 'fr' ? ' j' : 'd old'}</span>
    );
  }
  if (days > 30) {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
        borderRadius: 4, fontSize: 11, fontWeight: 500, fontFamily: FONTS.sans,
        background: 'var(--badge-yellow-bg)', color: 'var(--badge-yellow-text)',
      }}>{L.age_days_ago} {'\u00B7'} {days}{market === 'fr' ? ' ' + dayAgo : 'd ago'}</span>
    );
  }
  if (days >= 7) {
    return (
      <span style={{
        display: 'inline-flex', alignItems: 'center', padding: '2px 8px',
        borderRadius: 4, fontSize: 11, fontWeight: 500, fontFamily: FONTS.sans,
        background: 'var(--badge-muted-bg)', color: COLORS.tertiary,
      }}>{L.age_days_ago} {'\u00B7'} {days}{market === 'fr' ? ' ' + dayAgo : 'd ago'}</span>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Header metrics bar                                                 */
/* ------------------------------------------------------------------ */

function extractMetricFromProse(...texts: (string | undefined | null)[]): string | null {
  for (const text of texts) {
    if (!text) continue;
    // Revenue patterns: "$X billion", "€X billion", "£X million", "USD X.X billion", "revenue of $X"
    const revMatch = text.match(/(?:revenue[^.]*?)?[\$€£][\s]?[\d,.]+\s*(?:billion|million|trillion|bn|mn|B|M|T)/i)
      || text.match(/(?:USD|EUR|GBP|CHF)\s?[\d,.]+\s*(?:billion|million|trillion|bn|mn|B|M|T)/i);
    if (revMatch) return revMatch[0].replace(/^revenue[^$€£]*/i, '').trim();
  }
  return null;
}

function extractEmployeesFromProse(...texts: (string | undefined | null)[]): string | null {
  for (const text of texts) {
    if (!text) continue;
    // "~52,000 employees", "over 200,000 staff", "10,000+ employees", "workforce of 50,000"
    const empMatch = text.match(/(?:~|approximately |about |over |nearly |around )?[\d,]+\+?\s*(?:employees|staff|people|team members|workforce)/i)
      || text.match(/(?:workforce|headcount|team)\s+(?:of\s+)?(?:~|approximately |about |over |nearly |around )?[\d,]+/i);
    if (empMatch) {
      // Extract just the number portion
      const numMatch = empMatch[0].match(/((?:~|approximately |about |over |nearly |around )?[\d,]+\+?)/i);
      return numMatch ? numMatch[1].trim() : empMatch[0].trim();
    }
  }
  return null;
}

/* extractDesignOrgFromProse removed — Design Org metric replaced by ARR/Whitespace in MetricsBar */

export function MetricsBar({ pov, isMobile, revenueHeadline, revenueUsdSubtext }: { pov: any; hooksData?: any; personas?: any; isMobile?: boolean; revenueHeadline?: string | null; revenueUsdSubtext?: string | null }) {
  // Try structured fields first, then extract from prose
  const revenue = revenueHeadline !== undefined ? revenueHeadline : pov?.overview?.revenue || pov?.about?.revenue
    || extractMetricFromProse(pov?.about?.how_they_make_money, pov?.about?.what_they_do);
  const employees = pov?.overview?.employees
    || pov?.about?.employees
    || pov?.about?.headcount
    || pov?.overview?.headcount
    || pov?.org_structure?.total_headcount
    || extractEmployeesFromProse(pov?.about?.what_they_do, pov?.about?.who_they_are, pov?.org_structure?.structure_summary, pov?.about?.how_they_make_money);

  // Whitespace data
  const ws = pov?.whitespace_section;
  const currentArr = ws?.current_arr;
  // One arithmetic for the whole app — src/lib/whitespace-total.ts.
  const totalWhitespace = whitespaceTotalValue(pov);

  const fmtDollar = (v: number | null | undefined) => {
    if (v == null || isNaN(v)) return '\u2014';
    if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
    if (v >= 1_000) return `$${Math.round(v / 1_000)}k`;
    return `$${Math.round(v).toLocaleString()}`;
  };

  const items: { label: string; value: string; subtext?: string | null }[] = [];
  if (revenue) items.push({ label: 'REVENUE', value: typeof revenue === 'string' ? revenue : `$${revenue}`, subtext: revenueUsdSubtext });
  if (employees) items.push({ label: 'EMPLOYEES', value: typeof employees === 'number' ? employees.toLocaleString() : employees });
  if (currentArr != null) items.push({ label: 'ARR', value: fmtDollar(currentArr) });
  if (totalWhitespace != null) items.push({ label: 'WHITESPACE', value: fmtDollar(totalWhitespace) });

  if (items.length === 0) return null;

  const METRIC_ACCENTS = ['#7F77DD', '#1D9E75', '#378ADD', '#D85A30'];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
      gap: 8,
    }}>
      {items.map((item, i) => (
        <div key={i} style={{
          background: 'var(--color-background-primary)',
          border: '0.5px solid var(--color-border-tertiary)',
          borderTop: `3px solid ${METRIC_ACCENTS[i] || METRIC_ACCENTS[0]}`,
          borderRadius: 'var(--border-radius-md)',
          padding: '14px 16px',
          textAlign: 'center' as const,
        }}>
          <div style={{
            fontSize: 11,
            color: 'var(--color-text-secondary)',
            textTransform: 'uppercase' as const,
            letterSpacing: '0.05em',
            fontFamily: FONTS.sans,
            marginBottom: 6,
            textAlign: 'center' as const,
          }}>
            {item.label}
          </div>
          <div style={{
            fontSize: 22,
            fontWeight: 500,
            color: 'var(--color-text-primary)',
            fontFamily: FONTS.sans,
            textAlign: 'center' as const,
            lineHeight: 1,
          }}>
            {item.value}
          </div>
          {item.subtext && <div style={{ marginTop: 5, fontSize: 11, color: 'var(--color-text-secondary)', fontFamily: FONTS.sans }}>
            {item.subtext}
          </div>}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: ICP Fit                                                   */
/* ------------------------------------------------------------------ */

function IcpSection({ pov, sources, onCitationClick, market }: { pov: any; sources: any[]; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void; market?: string | null }) {
  const icp = pov?.icp_fit || pov?.icp_assessment;
  if (!icp) return null;
  const L = getLabels(market);
  return (
    <Section
      title={L.section_icp_fit}
      accent={SECTION_ACCENTS.icp}
      badge={<IcpBadge score={icp.score} size="small" market={market} />}
    >
      <CitedProse text={icp.rationale} sources={sources} onCitationClick={onCitationClick} />
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: About                                                     */
/* ------------------------------------------------------------------ */

function PulledNumbers({ pov, revenueHeadline }: { pov: any; revenueHeadline?: string | null }) {
  // Try to extract key numbers from the POV data
  const nums: { value: string; label: string }[] = [];

  const about = pov?.about || {};
  const overview = pov?.overview || {};

  // Structured fields first
  const rev = revenueHeadline !== undefined ? revenueHeadline : about.revenue || overview.revenue;
  if (rev) nums.push({ value: typeof rev === 'number' ? `$${rev.toLocaleString()}` : rev, label: 'Revenue' });

  const emp = about.employees || overview.employees || overview.headcount || about.headcount;
  if (emp) nums.push({ value: typeof emp === 'number' ? emp.toLocaleString() : emp, label: 'Employees' });

  if (about.customer_count || overview.customer_count)
    nums.push({ value: about.customer_count || overview.customer_count, label: 'Customers' });

  if (about.business_customers || overview.business_customers)
    nums.push({ value: about.business_customers || overview.business_customers, label: 'Business customers' });

  if (about.deposits || overview.deposits)
    nums.push({ value: about.deposits || overview.deposits, label: 'Deposits' });

  if (about.profit || overview.profit)
    nums.push({ value: about.profit || overview.profit, label: 'Profit' });

  if (about.founded || overview.founded)
    nums.push({ value: String(about.founded || overview.founded), label: 'Founded' });

  // Prose extraction fallback — runs when structured fields are empty
  if (revenueHeadline === undefined && !rev) {
    const about = pov?.about || {};
    const revExtracted = extractMetricFromProse(
      about.how_they_make_money, about.what_they_do, about.who_they_are
    );
    if (revExtracted) nums.push({ value: revExtracted, label: 'Revenue' });
  }

  if (nums.filter(n => n.label === 'Employees').length === 0) {
    const about = pov?.about || {};
    const empExtracted = extractEmployeesFromProse(
      about.what_they_do, about.who_they_are, pov?.org_structure?.structure_summary, about.how_they_make_money
    );
    if (empExtracted) nums.push({ value: empExtracted, label: 'Employees' });
  }

  if (nums.length === 0) return null;
  const display = nums.slice(0, 4);

  return (
    <div style={{
      display: 'flex', gap: 0, margin: '16px 0',
      borderTop: `1px solid ${COLORS.border}`, borderBottom: `1px solid ${COLORS.border}`,
      padding: '12px 0',
    }}>
      {display.map((n, i) => (
        <div key={i} style={{
          flex: 1, textAlign: 'center',
          borderRight: i < display.length - 1 ? `1px solid ${COLORS.border}` : 'none',
          padding: '0 12px',
        }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.body, fontFamily: FONTS.serif }}>{n.value}</div>
          <div style={{ fontSize: 10, color: COLORS.tertiary, fontFamily: FONTS.sans, marginTop: 2, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{n.label}</div>
        </div>
      ))}
    </div>
  );
}

function stripMarkdownHeaders(text: string): string {
  // If the text contains ## headers, only keep the prose before the first one
  // (the structured markdown under ## Overview / ## Organisation / ## Strategy
  // is redundant with the prose paragraphs and renders as an unreadable blob)
  const firstHeader = text.indexOf('##');
  if (firstHeader >= 0) {
    text = text.substring(0, firstHeader).trim();
    if (!text) return '';
  }
  return text
    .split('\n')
    .map(line => {
      if (/^#{1,3}\s/.test(line)) return '';
      if (/^\s*[-•]\s/.test(line)) return line.replace(/^\s*[-•]\s*/, '');
      return line;
    })
    .filter(line => line.trim() !== '')
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function AboutSection({ pov, sources, feedbackNode, onCitationClick, market, revenueHeadline }: { pov: any; sources: any[]; feedbackNode?: React.ReactNode; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void; market?: string | null; revenueHeadline?: string | null }) {
  if (!pov?.about && !revenueHeadline) return null;
  const about = pov?.about || {};
  const L = getLabels(market);

  const cleanWhatTheyDo = about.what_they_do ? stripMarkdownHeaders(about.what_they_do) : null;

  return (
    <Section title={L.section_about} accent={SECTION_ACCENTS.about} feedbackNode={feedbackNode} market={market}>
      {/* Narrative intro */}
      {(about.who_they_are || cleanWhatTheyDo) && (
        <CitedProse text={about.who_they_are || cleanWhatTheyDo} sources={sources} onCitationClick={onCitationClick} />
      )}

      {/* Pulled numbers */}
      <PulledNumbers pov={pov} revenueHeadline={revenueHeadline} />

      {/* what_they_do prose (only content before ## headers, if who_they_are already shown) */}
      {about.who_they_are && cleanWhatTheyDo && (
        <CitedProse text={cleanWhatTheyDo} sources={sources} style={{ fontWeight: 400 }} onCitationClick={onCitationClick} />
      )}

      {/* Strategy callout — if a dedicated strategy field exists */}
      {(pov?.why_anything?.corporate_strategy && !about.strategy) ? null : about.strategy && (
        <div style={{
          background: 'var(--badge-indigo-bg)', borderRadius: 6,
          padding: '14px 16px', marginTop: 12,
        }}>
          <div style={{
            fontSize: 11, fontWeight: 700, color: 'var(--badge-indigo-text)',
            textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6,
            fontFamily: FONTS.sans,
          }}>{L.callout_strategy}</div>
          <CitedProse text={about.strategy} sources={sources} style={{ fontWeight: 400 }} onCitationClick={onCitationClick} />
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Organisational Structure                                  */
/* ------------------------------------------------------------------ */

function OrgStructureSection({ pov, market }: { pov: any; market?: string | null }) {
  const org = pov?.org_structure;
  const L = getLabels(market);

  // Filter divisions to only those with meaningful content
  const meaningfulDivisions = (org?.divisions || []).filter((div: any) => {
    if (typeof div === 'string') return div.trim().length > 0;
    return (div.name && div.name.trim().length > 0) || (div.description && div.description.trim().length > 0);
  });

  // Only show section when there's enough content to be useful:
  // - At least 2 meaningful divisions, OR
  // - A substantial structure_summary (> 50 chars)
  const hasMeaningfulContent =
    meaningfulDivisions.length >= 2 ||
    (org?.structure_summary && org.structure_summary.length > 50);

  if (!hasMeaningfulContent) return null;

  return (
    <Section title={L.section_org_structure} accent={SECTION_ACCENTS.about} defaultOpen={false} market={market}>
      {org.structure_summary && (
        <p style={{ fontSize: 17, lineHeight: 1.75, color: COLORS.body, fontFamily: FONTS.sans, margin: '0 0 12px', fontWeight: 400, overflowWrap: 'anywhere' }}>
          {org.structure_summary}
        </p>
      )}
      {org.structure_type && (
        <span style={{
          fontSize: 11, padding: '2px 8px', borderRadius: 10,
          background: SECTION_ACCENTS.about + '18', color: SECTION_ACCENTS.about,
          fontWeight: 600, fontFamily: FONTS.sans, marginBottom: 12, display: 'inline-block',
        }}>
          {org.structure_type}
        </span>
      )}
      {meaningfulDivisions.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12, overflowWrap: 'anywhere' }}>
          {meaningfulDivisions.map((div: any, i: number) => (
            <div key={i} style={{
              borderLeft: `3px solid ${SECTION_ACCENTS.about}`,
              padding: '10px 14px', borderRadius: '0 6px 6px 0',
            }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: COLORS.body, fontFamily: FONTS.sans }}>
                {typeof div === 'string' ? div : div.name}
              </div>
              {typeof div !== 'string' && div.description && (
                <div style={{ fontSize: 14, color: COLORS.secondary, fontFamily: FONTS.sans, marginTop: 2, lineHeight: 1.5 }}>
                  {div.description}
                </div>
              )}
              {typeof div !== 'string' && div.estimated_headcount && (
                <div style={{ fontSize: 12, color: COLORS.faint, fontFamily: FONTS.sans, marginTop: 2 }}>
                  {div.estimated_headcount}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Why Anything                                              */
/* ------------------------------------------------------------------ */

function ExpandableObjective({ objective, index, sources, onCitationClick }: { objective: any; index: number; sources?: any[]; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void }) {
  const [open, setOpen] = useState(false);
  const title = typeof objective === 'string' ? objective : (objective?.objective || objective?.title || `Objective ${index + 1}`);
  const detail = typeof objective === 'string' ? null : (objective?.detail || objective?.description || objective?.narrative);

  return (
    <div style={{
      padding: '10px 0',
      borderBottom: `1px solid ${COLORS.borderLight}`,
    }}>
      <div
        role={detail ? 'button' : undefined}
        tabIndex={detail ? 0 : undefined}
        aria-expanded={detail ? open : undefined}
        onClick={() => detail && setOpen(o => !o)}
        onKeyDown={event => detail && activateDisclosure(event, () => setOpen(o => !o))}
        style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}
      >
        {detail && <ItemChevron open={open} />}
        <div style={{ flex: 1, cursor: detail ? 'pointer' : 'default' }}>
          <CitedProse text={title} sources={sources} style={{ fontSize: 17, fontWeight: 500, lineHeight: 1.5 }} onCitationClick={onCitationClick} />
        </div>
      </div>
      {open && detail && (
        <div style={{ marginTop: 8, marginLeft: 32 }}>
          <CitedProse text={detail} sources={sources} style={{ fontSize: 17, lineHeight: 1.65, color: COLORS.secondary }} onCitationClick={onCitationClick} />
        </div>
      )}
    </div>
  );
}

function WhyAnythingSection({ pov, sources, feedbackNode, onCitationClick, market }: { pov: any; sources: any[]; feedbackNode?: React.ReactNode; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void; market?: string | null }) {
  const wa = pov?.why_anything;
  if (!wa) return null;
  const objectives = wa.strategic_objectives || [];
  const L = getLabels(market);

  return (
    <Section
      title={L.section_why_anything}
      accent={SECTION_ACCENTS.whyAnything}
      count={objectives.length > 0 ? `${objectives.length} ${L.count_objectives}` : undefined}
      feedbackNode={feedbackNode}
      market={market}
    >
      {/* Corporate strategy callout */}
      {wa.corporate_strategy && (
        <div style={{
          background: 'var(--badge-yellow-bg)', borderRadius: 6,
          padding: '14px 16px', marginBottom: 16,
        }}>
          <div style={{
            fontSize: 11, fontWeight: 700, color: 'var(--badge-yellow-text)',
            textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6,
            fontFamily: FONTS.sans,
          }}>{L.callout_corporate_strategy}</div>
          <CitedProse text={wa.corporate_strategy} sources={sources} onCitationClick={onCitationClick} />
        </div>
      )}

      {/* Narrative */}
      {wa.narrative && (
        <div style={{ marginBottom: 16 }}>
          <CitedProse text={wa.narrative} sources={sources} onCitationClick={onCitationClick} />
        </div>
      )}

      {/* Macro forces callout */}
      {wa.macro_forces && (
        <div style={{
          background: 'var(--badge-red-bg)', borderRadius: 6,
          padding: '14px 16px', marginBottom: 16,
        }}>
          <div style={{
            fontSize: 11, fontWeight: 700, color: 'var(--badge-red-text)',
            textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6,
            fontFamily: FONTS.sans,
          }}>{L.callout_macro_forces}</div>
          <CitedProse text={wa.macro_forces} sources={sources} onCitationClick={onCitationClick} />
        </div>
      )}

      {/* Strategic objectives — expandable rows */}
      {objectives.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          {objectives.map((obj: any, i: number) => (
            <ExpandableObjective key={i} objective={obj} index={i} sources={sources} onCitationClick={onCitationClick} />
          ))}
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Why Now                                                   */
/* ------------------------------------------------------------------ */

function TriggerBlock({ trigger, sources, onCitationClick }: { trigger: any; sources?: any[]; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void }) {
  const [expanded, setExpanded] = useState(false);
  const cat = (trigger?.category || trigger?.type || 'BUSINESS').toUpperCase();
  const style = TRIGGER_COLORS[cat] || TRIGGER_COLORS.BUSINESS;

  return (
    <div style={{
      borderLeft: `3px solid ${style.border}`,
      padding: '12px 16px', marginBottom: 10,
      borderRadius: '0 6px 6px 0',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{
          fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
          textTransform: 'uppercase', color: style.text,
          fontFamily: FONTS.sans,
        }}>
          {cat}
        </span>
      </div>

      <div style={{
        fontSize: 16, color: COLORS.body, lineHeight: 1.5,
        fontWeight: 500, fontFamily: FONTS.sans, marginBottom: 4,
      }}>
        {trigger?.trigger}
      </div>

      {trigger?.evidence && (
        <Trunc lines={2} expanded={expanded} onToggle={() => setExpanded(e => !e)}>
          <div style={{ fontSize: 16, color: COLORS.secondary, fontFamily: FONTS.sans }}>
            <CitedProse text={trigger.evidence} sources={sources} onCitationClick={onCitationClick} />
          </div>
        </Trunc>
      )}

      {trigger?.source_url && (
        <a href={trigger.source_url} target="_blank" rel="noopener noreferrer"
          style={{
            fontSize: 12, color: COLORS.purple, display: 'inline-flex',
            alignItems: 'center', gap: 3, marginTop: 4, textDecoration: 'none',
            fontFamily: FONTS.sans,
          }}>
          Source <span style={{ fontSize: 10 }}>{'\u2197'}</span>
        </a>
      )}
    </div>
  );
}

function WhyNowSection({ pov, sources, feedbackNode, onCitationClick, market }: { pov: any; sources?: any[]; feedbackNode?: React.ReactNode; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void; market?: string | null }) {
  const triggers = pov?.why_now?.triggers || [];
  if (triggers.length === 0) return null;
  const L = getLabels(market);

  return (
    <Section title={L.section_why_now} accent={SECTION_ACCENTS.whyNow} count={`${triggers.length} ${L.count_triggers}`} feedbackNode={feedbackNode} market={market}>
      {pov?.why_now?.urgency_rationale && (
        <div style={{ marginBottom: 16 }}>
          <CitedProse text={pov.why_now.urgency_rationale} sources={sources} onCitationClick={onCitationClick} />
        </div>
      )}
      {triggers.map((t: any, i: number) => (
        <TriggerBlock key={i} trigger={t} sources={sources} onCitationClick={onCitationClick} />
      ))}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Why Figma                                                 */
/* ------------------------------------------------------------------ */

function ProductItem({ product, sources, onCitationClick, citedRelevance }: {
  product: any; sources?: any[]; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void;
  citedRelevance?: React.ReactNode;
}) {
  const name = product?.product || '';
  const relevance = product?.relevance || '';

  return (
    <div style={{
      borderLeft: `2px solid ${COLORS.purple}`,
      paddingLeft: 14, marginBottom: 12,
    }}>
      <div style={{
        fontSize: 16, fontWeight: 600, color: COLORS.purple,
        fontFamily: FONTS.sans, marginBottom: relevance ? 6 : 0,
      }}>
        {name}
      </div>
      {relevance && (
        citedRelevance ? <p>{citedRelevance}</p>
          : <CitedProse text={relevance} sources={sources} style={{ fontSize: 15, color: COLORS.secondary, lineHeight: 1.6, fontWeight: 400 }} onCitationClick={onCitationClick} />
      )}
    </div>
  );
}

function WhyFigmaSection({ pov, sources, feedbackNode, onCitationClick, market }: { pov: any; sources: any[]; feedbackNode?: React.ReactNode; onCitationClick?: (i: number, src: any, e: React.MouseEvent) => void; market?: string | null }) {
  const wf = pov?.why_figma;
  if (!wf) return null;
  const products = wf.primary_products || [];
  const di = wf.design_infrastructure;
  const painSignals = wf.pain_signals || wf.what_they_say || [];
  const [showAllProducts, setShowAllProducts] = useState(products.length <= 6);
  const L = getLabels(market);

  return (
    <Section title={L.section_why_figma} accent={SECTION_ACCENTS.whyFigma} count={products.length > 0 ? `${products.length} ${L.count_products}` : undefined} feedbackNode={feedbackNode} market={market}>
      {/* What They're Saying — exec quotes before strongest angle */}
      {painSignals.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{
            fontSize: 12, fontWeight: 700, color: COLORS.purple,
            textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10,
            fontFamily: FONTS.sans,
          }}>{L.callout_what_theyre_saying}</div>
          {painSignals.map((ps: any, i: number) => (
            <div key={i} style={{
              borderLeft: `3px solid ${COLORS.purple}`,
              padding: '10px 14px', marginBottom: 8,
              borderRadius: '0 6px 6px 0',
            }}>
              <div style={{
                fontStyle: 'italic', fontSize: 17,
                color: COLORS.body, lineHeight: 1.6,
                fontFamily: FONTS.serif,
              }}>
                &ldquo;{ps.quote}&rdquo;
              </div>
              {ps.speaker && (
                <div style={{ fontSize: 12, fontWeight: 500, color: COLORS.purple, marginTop: 4, fontFamily: FONTS.sans }}>
                  {ps.speaker}
                </div>
              )}
              {ps.relevance && (
                <div style={{ fontSize: 14, color: COLORS.tertiary, marginTop: 2, fontFamily: FONTS.sans }}>{ps.relevance}</div>
              )}
              {ps.source && (
                <a href={ps.source} target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: 11, color: COLORS.purple, marginTop: 4, display: 'inline-flex', alignItems: 'center', gap: 3, textDecoration: 'none' }}>
                  Source <span style={{ fontSize: 10 }}>{'\u2197'}</span>
                </a>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Strongest angle */}
      {wf.strongest_angle && (
        <div style={{
          borderLeft: `3px solid ${COLORS.purple}`,
          padding: '12px 16px', marginBottom: 16,
          borderRadius: '0 6px 6px 0',
        }}>
          <div style={{
            fontSize: 11, fontWeight: 700, color: COLORS.purple,
            textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6,
            fontFamily: FONTS.sans,
          }}>{L.callout_strongest_angle}</div>
          <CitedProse text={wf.strongest_angle} sources={sources} style={{ fontSize: 16, lineHeight: 1.7, fontWeight: 400 }} onCitationClick={onCitationClick} />
        </div>
      )}

      {/* Rationale — split into scannable paragraphs */}
      {wf.rationale && (
        <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {wf.rationale.split(/\n\n+/).map((para: string, i: number) => (
            <CitedProse key={i} text={para.trim()} sources={sources} style={{ fontWeight: 400 }} onCitationClick={onCitationClick} />
          ))}
        </div>
      )}

      {/* Products — always expanded, no accordion */}
      {products.length > 0 && (
        <div style={{ marginBottom: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(showAllProducts ? products : products.slice(0, 6)).map((p: any, i: number) => (
            <ProductItem key={i} product={p} sources={sources} onCitationClick={onCitationClick} />
          ))}
          {!showAllProducts && products.length > 6 && (
            <button
              onClick={() => setShowAllProducts(true)}
              style={{
                fontSize: 13, color: COLORS.purple, background: 'none',
                border: 'none', cursor: 'pointer', padding: '4px 0',
                fontFamily: FONTS.sans, fontWeight: 500, textAlign: 'left',
              }}
            >
              {market === 'fr' ? `Afficher les ${products.length} produits` : `Show all ${products.length} products`}
            </button>
          )}
        </div>
      )}

      {/* Design Infrastructure subsection */}
      {di && (di.design_team_size || di.handoff_approach || di.multi_brand_complexity || (di.confirmed_tools || []).length > 0 || (di.named_systems || []).length > 0 || (di.pain_quotes || []).length > 0) && (
        <div style={{
          marginTop: 16, marginBottom: 16,
          borderLeft: `3px solid ${COLORS.purple}`,
          padding: '12px 16px',
          borderRadius: '0 6px 6px 0',
        }}>
          <div style={{
            fontSize: 11, fontWeight: 700, color: COLORS.purple,
            textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10,
            fontFamily: FONTS.sans,
          }}>{L.callout_design_infrastructure}</div>

          {di.design_team_size && (
            <div style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.tertiary, fontFamily: FONTS.sans, marginRight: 6 }}>
                {L.callout_design_team}:
              </span>
              <span style={{ fontSize: 14, color: COLORS.body, fontFamily: FONTS.sans, lineHeight: 1.5 }}>
                {di.design_team_size}
              </span>
            </div>
          )}

          {di.handoff_approach && (
            <div style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.tertiary, fontFamily: FONTS.sans, marginRight: 6 }}>
                {L.callout_handoff}:
              </span>
              <span style={{ fontSize: 14, color: COLORS.body, fontFamily: FONTS.sans, lineHeight: 1.5 }}>
                {di.handoff_approach}
              </span>
            </div>
          )}

          {di.multi_brand_complexity && (
            <div style={{ marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.tertiary, fontFamily: FONTS.sans, marginRight: 6 }}>
                {L.callout_multi_brand}:
              </span>
              <span style={{ fontSize: 14, color: COLORS.body, fontFamily: FONTS.sans, lineHeight: 1.5 }}>
                {di.multi_brand_complexity}
              </span>
            </div>
          )}

          {Array.isArray(di.pain_quotes) && di.pain_quotes.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.tertiary, fontFamily: FONTS.sans, marginBottom: 4 }}>
                {L.callout_pain_quotes}
              </div>
              {di.pain_quotes.map((pq: any, i: number) => {
                const quoteText = typeof pq === 'string' ? pq : (pq?.quote || pq?.text || '');
                const speaker = typeof pq === 'string' ? null : (pq?.speaker || pq?.source);
                return quoteText ? (
                  <div key={i} style={{ fontSize: 14, fontStyle: 'italic', color: COLORS.body, fontFamily: FONTS.serif, lineHeight: 1.6, marginBottom: 4 }}>
                    &ldquo;{quoteText}&rdquo;
                    {speaker && <span style={{ fontStyle: 'normal', fontSize: 12, color: COLORS.tertiary, fontFamily: FONTS.sans }}> {'\u2014'} {speaker}</span>}
                  </div>
                ) : null;
              })}
            </div>
          )}
        </div>
      )}

      {/* Entry Point (short footer when we have any infra signal) */}
      {di && (
        (() => {
          const hasConfirmedFigma = (di.confirmed_tools || []).some((t: string) =>
            (typeof t === 'string' ? t : '').toLowerCase().includes(SELLER.toLowerCase())
          );
          const namedSystem = (di.named_systems || [])[0];
          const systemName = typeof namedSystem === 'string' ? namedSystem : namedSystem?.name;

          if (!hasConfirmedFigma && !systemName) return null;

          const parts: string[] = [];
          if (hasConfirmedFigma) parts.push(market === 'fr' ? `${SELLER} confirm\u00E9 en utilisation active` : `${SELLER} confirmed in active use`);
          if (systemName) parts.push(`${market === 'fr' ? 'Design system' : 'Design system'}: ${systemName}`);

          return (
            <div style={{
              fontSize: 13, color: COLORS.secondary, fontFamily: FONTS.sans,
              marginTop: 12, paddingTop: 12, borderTop: `0.5px solid ${COLORS.borderLight}`,
              lineHeight: 1.5,
            }}>
              <span style={{ fontWeight: 500, color: COLORS.tertiary, textTransform: 'uppercase', fontSize: 10, letterSpacing: '0.05em' }}>
                {L.callout_entry_point}
              </span>
              {' \u2014 '}
              {parts.join('. ')}
              {parts.length > 0 && '.'}
            </div>
          );
        })()
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Research Deep Dive                                        */
/* ------------------------------------------------------------------ */

function DeepDiveSubsection({ heading, body, citations, onCitationClick, defaultOpen = false }: {
  heading: string;
  body: string;
  citations?: DeepDiveCitationResolver;
  onCitationClick?: (index: number, source: any, event: React.MouseEvent) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ marginBottom: 4 }}>
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onKeyDown={event => activateDisclosure(event, () => setOpen(o => !o))}
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 0', cursor: 'pointer', userSelect: 'none',
          borderBottom: `1px solid ${COLORS.borderLight}`,
        }}
      >
        <ItemChevron open={open} />
        <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.body, fontFamily: FONTS.sans }}>
          {heading}
        </span>
      </div>
      {open && (
        <div style={{ padding: '12px 0 8px 32px', fontSize: 16, lineHeight: 1.7, color: COLORS.secondary }}>
          <IntelMarkdown text={body} citations={citations} onCitationClick={onCitationClick} />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Whitespace & Opportunity                                           */
/* ------------------------------------------------------------------ */

const FIGMA_PRICES = {
  fullSeat: 90,    // per seat per month
  devSeat: 35,     // per seat per month
  collabSeat: 5,   // per seat per month (not used in display but keep for reference)
};

/**
 * Which of the four whitespace states this brief is in.
 *
 * MUST agree with resolveWhitespaceState() in the pipeline repo's
 * src/utils/whitespace-state.mjs — that file is the definition and carries the
 * full rationale; this is the portal's copy because the portal cannot import from
 * the pipeline. test/unit/whitespace-state.test.mjs there pins these four string
 * literals, so a rename breaks a test rather than quietly desynchronising the two
 * renderers.
 *
 * The short version of why it exists: "no whitespace record" and "a whitespace
 * record measuring zero" used to reach this component identically, and this
 * component answered both by returning null. A net-new prospect nobody has ever
 * scored therefore looked exactly like a fully-penetrated account, and the wrong
 * reading of a blank section — "no room here" — is the expensive one.
 */
type WsState = 'enriched' | 'record_no_opportunity' | 'no_record' | 'unknown' | 'not_run';

function resolveWhitespaceState(pov: any): WsState {
  const explicit = pov?._meta?.whitespace_data_state;
  if (explicit === 'enriched' || explicit === 'record_no_opportunity'
      || explicit === 'no_record' || explicit === 'unknown'
      || explicit === 'not_run') return explicit;

  // A brief written before the field existed. Classified from what it does carry,
  // so an old brief re-read today is treated as honestly as a new one — but never
  // reclassified as record_no_opportunity, which asserts a measurement an old
  // brief holds no evidence of.
  const meta = pov?._meta || {};
  if (meta.whitespace_available === false) {
    const reason = meta.whitespace_skip_reason;
    return (reason === 'new_prospect_no_whitespace_record'
      || reason === 'no_data'
      || reason === 'locked_account_no_whitespace_row') ? 'no_record' : 'unknown';
  }
  if (pov?.whitespace_section) return 'enriched';
  if (meta.whitespace_available === true) return 'enriched';
  // No whitespace metadata of any kind — M1.5 never reported on this brief. Every
  // brief written before M1.5 existed is in this state, and putting a "could not be
  // resolved" notice on all of them would be making a claim they never made.
  return 'not_run';
}

function WhitespaceDate({ asOf }: { asOf?: string }) {
  return asOf ? <p style={{ color: COLORS.tertiary, fontSize: 12, margin: '0 0 12px' }}>Data as of {asOf.slice(0, 10)}</p> : null;
}

/** The panel drawn when there are no figures to draw. Never null. */
function WhitespaceNotice({ state, pov, market, feedbackNode }: {
  state: 'record_no_opportunity' | 'no_record' | 'unknown';
  pov: any; market?: string | null; feedbackNode?: React.ReactNode;
}) {
  const L = getLabels(market);
  const COPY = {
    no_record: { heading: L.ws_no_record_heading, body: L.ws_no_record_body, accent: COLORS.tertiary },
    record_no_opportunity: { heading: L.ws_zero_heading, body: L.ws_zero_body, accent: '#0891b2' },
    unknown: { heading: L.ws_unknown_heading, body: L.ws_unknown_body, accent: '#d97706' },
  }[state];
  const reason = pov?._meta?.whitespace_skip_reason;
  const asOf = pov?._meta?.whitespace_data_as_of;

  return (
    <Section title={L.section_whitespace} accent={COLORS.purple} defaultOpen={false} feedbackNode={feedbackNode} market={market}>
      <WhitespaceDate asOf={asOf} />
      <div style={{
        background: 'var(--brief-surface)',
        borderLeft: `3px solid ${COPY.accent}`,
        borderRadius: '0 8px 8px 0',
        padding: '14px 16px',
      }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: COLORS.heading, marginBottom: 6 }}>
          {COPY.heading}
        </div>
        <div style={{ fontSize: 14, color: COLORS.body, lineHeight: 1.65 }}>
          {COPY.body}
        </div>
        {reason && (
          <div style={{ fontSize: 11, color: COLORS.faint, marginTop: 12, fontFamily: 'ui-monospace, monospace' }}>
            {reason}
          </div>
        )}
      </div>
    </Section>
  );
}

function WhitespaceSection({ pov, feedbackNode, market }: { pov: any; feedbackNode?: React.ReactNode; market?: string | null }) {
  // Four states, one branch. A brief with no state field resolves to 'enriched'
  // and falls through to exactly the code that has always rendered it.
  const state = resolveWhitespaceState(pov);
  // 'not_run' renders nothing, exactly as before. See the comment in
  // resolveWhitespaceState.
  if (state === 'not_run') return null;
  if (state !== 'enriched') {
    return <WhitespaceNotice state={state} pov={pov} market={market} feedbackNode={feedbackNode} />;
  }
  if (!pov?.whitespace_section) {
    return <WhitespaceNotice state="unknown" pov={pov} market={market} feedbackNode={feedbackNode} />;
  }

  const ws = pov.whitespace_section;
  const gaps = ws.key_gaps || {};
  const services: any[] = foundServiceTriggers(ws);
  const L = getLabels(market);

  // Format currency
  const fmtDollar = (v: number) => {
    if (v == null || isNaN(v)) return '$0';
    if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
    return `$${Math.round(v).toLocaleString()}`;
  };

  // Calculate seat gap values
  // Per-bucket figures are still needed for the individual rows; the TOTAL is
  // not re-derived here. One arithmetic — src/lib/whitespace-total.ts — which
  // scripts/verify-whitespace-total.mjs asserts against both PDF generators.
  const devGapVal = Math.max(0, Math.round(gaps.dev_mode?.gap || 0)) * FIGMA_PRICES.devSeat * 12;
  const designerGapVal = Math.max(0, Math.round(gaps.full_seats_designers?.gap || 0)) * FIGMA_PRICES.fullSeat * 12;
  const pmGapVal = Math.max(0, Math.round(gaps.make_pm?.gap || 0)) * FIGMA_PRICES.fullSeat * 12;
  const govVal = gaps.governance_plus?.value || 0;
  const euVal = gaps.enterprise_upgrade?.eligible ? (gaps.enterprise_upgrade?.value || 0) : 0;
  const servicesFloor = servicesArrFloor(ws);
  const totalWhitespace = whitespaceTotalValue(pov) ?? 0;

  const ACCENT = {
    devMode: '#7c3aed',
    fullSeat: '#0891b2',
    governance: '#dc2626',
    enterprise: '#4361ee',
    services: '#059669',
    arrFloor: '#ca8a04',
  };

  return (
    <Section title={L.section_whitespace} accent={COLORS.purple} defaultOpen={false} feedbackNode={feedbackNode} market={market}>
      <WhitespaceDate asOf={pov?._meta?.whitespace_data_as_of} />
      {/* Metrics row */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
        {[
          { label: L.ws_current_arr, value: ws.current_arr == null ? formatMoney(ws.current_arr) : fmtDollar(ws.current_arr) },
          { label: L.ws_total_whitespace, value: fmtDollar(totalWhitespace) },
          { label: L.ws_yoy_growth, value: ws.arr_growth_yoy || '—' },
        ].map((m, i) => (
          <div key={i} style={{ background: 'var(--brief-surface)', borderRadius: 8, padding: '10px 12px', flex: 1, minWidth: 120 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: COLORS.faint, textTransform: 'uppercase' as const, letterSpacing: '0.06em' }}>{m.label}</div>
            <div style={{ fontFamily: FONTS.serif, fontSize: 20, fontWeight: 500, color: COLORS.heading, marginTop: 4 }}>{m.value}</div>
          </div>
        ))}
      </div>

      {/* Seat opportunities */}
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', color: COLORS.tertiary, textTransform: 'uppercase' as const, marginBottom: 10 }}>
        {L.ws_seat_opportunities}
      </div>

      {/* Dev Mode */}
      {gaps.dev_mode?.gap > 0 && (
        <div style={{ borderLeft: `3px solid ${ACCENT.devMode}`, padding: '12px 16px', marginBottom: 10, borderRadius: '0 6px 6px 0' }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em', color: ACCENT.devMode, marginBottom: 4 }}>{L.ws_dev_mode}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.heading }}>{L.ws_dev_mode_seats}</span>
            <span style={{ fontFamily: FONTS.serif, fontSize: 18, fontWeight: 500, color: COLORS.heading }}>{fmtDollar(devGapVal)}</span>
          </div>
          <div style={{ marginTop: 6 }}>
            <div style={{ height: 3, background: 'var(--brief-bar)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ height: '100%', background: ACCENT.devMode, width: `${Math.min(100, ((gaps.dev_mode.licensed || 0) / Math.max(gaps.dev_mode.universe || 1, 1)) * 100)}%`, borderRadius: 2 }} />
            </div>
            <div style={{ fontSize: 12, color: COLORS.faint, marginTop: 3 }}>{market === 'fr' ? `${gaps.dev_mode.licensed} sur ${Math.round(gaps.dev_mode.universe)} sous licence` : `${gaps.dev_mode.licensed} of ${Math.round(gaps.dev_mode.universe)} licensed`}</div>
          </div>
        </div>
      )}

      {/* Designer seats */}
      {gaps.full_seats_designers?.gap > 0 && (
        <div style={{ borderLeft: `3px solid ${ACCENT.fullSeat}`, padding: '12px 16px', marginBottom: 10, borderRadius: '0 6px 6px 0' }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em', color: ACCENT.fullSeat, marginBottom: 4 }}>{L.ws_full_seat_design}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.heading }}>{L.ws_designer_seats}</span>
            <span style={{ fontFamily: FONTS.serif, fontSize: 18, fontWeight: 500, color: COLORS.heading }}>{fmtDollar(designerGapVal)}</span>
          </div>
          <div style={{ marginTop: 6 }}>
            <div style={{ height: 3, background: 'var(--brief-bar)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ height: '100%', background: ACCENT.fullSeat, width: `${Math.min(100, ((gaps.full_seats_designers.licensed || 0) / Math.max(gaps.full_seats_designers.universe || 1, 1)) * 100)}%`, borderRadius: 2 }} />
            </div>
            <div style={{ fontSize: 12, color: COLORS.faint, marginTop: 3 }}>{market === 'fr' ? `${gaps.full_seats_designers.licensed} sur ${Math.round(gaps.full_seats_designers.universe)} sous licence` : `${gaps.full_seats_designers.licensed} of ${Math.round(gaps.full_seats_designers.universe)} licensed`}</div>
          </div>
        </div>
      )}

      {/* PM / Make seats */}
      {gaps.make_pm?.gap > 0 && (
        <div style={{ borderLeft: `3px solid ${ACCENT.fullSeat}`, padding: '12px 16px', marginBottom: 10, borderRadius: '0 6px 6px 0' }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em', color: ACCENT.fullSeat, marginBottom: 4 }}>{L.ws_full_seat_make}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.heading }}>{L.ws_pm_make_seats}</span>
            <span style={{ fontFamily: FONTS.serif, fontSize: 18, fontWeight: 500, color: COLORS.heading }}>{fmtDollar(pmGapVal)}</span>
          </div>
          <div style={{ marginTop: 6 }}>
            <div style={{ height: 3, background: 'var(--brief-bar)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ height: '100%', background: ACCENT.fullSeat, width: `${Math.min(100, ((gaps.make_pm.licensed || 0) / Math.max(gaps.make_pm.universe || 1, 1)) * 100)}%`, borderRadius: 2 }} />
            </div>
            <div style={{ fontSize: 12, color: COLORS.faint, marginTop: 3 }}>{market === 'fr' ? `${gaps.make_pm.licensed} sur ${Math.round(gaps.make_pm.universe)} sous licence` : `${gaps.make_pm.licensed} of ${Math.round(gaps.make_pm.universe)} licensed`}</div>
          </div>
        </div>
      )}

      {/* Governance+ */}
      {govVal > 0 && (
        <div style={{ borderLeft: `3px solid ${ACCENT.governance}`, padding: '12px 16px', marginBottom: 10, borderRadius: '0 6px 6px 0' }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em', color: ACCENT.governance, marginBottom: 4 }}>{L.ws_governance_plus}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.heading }}>{L.ws_governance_plus_addon}</span>
            <span style={{ fontFamily: FONTS.serif, fontSize: 18, fontWeight: 500, color: COLORS.heading }}>{fmtDollar(govVal)}</span>
          </div>
          {gaps.governance_plus?.priority && (
            <span style={{ fontSize: 10, background: 'var(--badge-red-bg)', color: 'var(--badge-red-text)', borderRadius: 20, padding: '2px 8px', fontWeight: 600, display: 'inline-block', marginTop: 6 }}>{L.ws_priority}</span>
          )}
          {gaps.governance_plus?.reason && (
            <div style={{ fontSize: 15, color: COLORS.secondary, lineHeight: 1.65, marginTop: 6 }}>{gaps.governance_plus.reason}</div>
          )}
        </div>
      )}

      {/* Enterprise upgrade */}
      {euVal > 0 && (
        <div style={{ borderLeft: `3px solid ${ACCENT.enterprise}`, padding: '12px 16px', marginBottom: 10, borderRadius: '0 6px 6px 0' }}>
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em', color: ACCENT.enterprise, marginBottom: 4 }}>{L.ws_enterprise_upgrade}</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.heading }}>{L.ws_enterprise_tier_upgrade}</span>
            <span style={{ fontFamily: FONTS.serif, fontSize: 18, fontWeight: 500, color: COLORS.heading }}>{fmtDollar(euVal)}</span>
          </div>
        </div>
      )}

      {/* Services opportunities */}
      {services.length > 0 && (
        <>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', color: COLORS.tertiary, textTransform: 'uppercase' as const, marginTop: 18, marginBottom: 10 }}>
            {L.ws_services_opportunities}
          </div>
          {services.map((s: any, i: number) => (
            <div key={i} style={{ borderLeft: `3px solid ${ACCENT.services}`, padding: '12px 16px', marginBottom: 10, borderRadius: '0 6px 6px 0' }}>
              <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em', color: ACCENT.services, marginBottom: 4 }}>{L.ws_services_trigger}</div>
              <div style={{ fontSize: 16, fontWeight: 500, color: COLORS.heading }}>{s.engagement_label}</div>
              {s.evidence && (
                <div style={{ fontSize: 14, fontStyle: 'italic', color: COLORS.tertiary, marginTop: 8, paddingTop: 8, borderTop: `1px solid #f5f3ef`, lineHeight: 1.6 }}>{s.evidence.replace(/\s*\[SOURCE:\s*https?:\/\/[^\]]+\]/gi, '')}</div>
              )}
            </div>
          ))}

          {/* ARR floor */}
          <div style={{ borderLeft: `3px solid ${ACCENT.arrFloor}`, padding: '12px 16px', marginBottom: 10, borderRadius: '0 6px 6px 0' }}>
            <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.06em', color: ACCENT.arrFloor, marginBottom: 4 }}>{L.ws_arr_minimum}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontSize: 16, fontWeight: 500, color: COLORS.heading }}>{L.ws_services_floor}</span>
              <span style={{ fontFamily: FONTS.serif, fontSize: 18, fontWeight: 500, color: COLORS.heading }}>{fmtDollar(servicesFloor)}</span>
            </div>
            <div style={{ fontSize: 15, color: COLORS.secondary, lineHeight: 1.65, marginTop: 6 }}>{L.ws_arr_floor_note}</div>
          </div>
        </>
      )}

      {/* Total Whitespace */}
      <div style={{ borderTop: `1px solid ${COLORS.border}`, padding: '14px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 }}>
        <span style={{ fontSize: 13, color: COLORS.tertiary }}>{L.ws_total_whitespace_footer}</span>
        <span style={{ fontFamily: FONTS.serif, fontSize: 24, fontWeight: 500, color: COLORS.heading }}>{fmtDollar(totalWhitespace)}</span>
      </div>
    </Section>
  );
}

function ResearchDeepDiveSection({ pov, sources, onCitationClick, feedbackNode, market }: {
  pov: any;
  sources?: any[];
  onCitationClick?: (index: number, source: any, event: React.MouseEvent) => void;
  feedbackNode?: React.ReactNode;
  market?: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const intel = pov?.distilled_intel || pov?.research_deep_dive;
  console.log('[BriefView] distilled_intel length:', intel ? intel.length : 0);
  const L = getLabels(market);
  const cleanIntel = intel ? intel.split('---SOURCE_DECISIONS_START---')[0].trim() : '';
  const citations = useMemo(
    () => (cleanIntel ? buildDeepDiveCitations(cleanIntel, sources, pov?.intel_sources) : undefined),
    [cleanIntel, sources, pov?.intel_sources],
  );

  if (!intel) {
    return (
      <Section title={L.section_research_deep_dive} accent={SECTION_ACCENTS.researchDeepDive} feedbackNode={feedbackNode} market={market}>
        <p style={{ fontSize: 14, color: COLORS.faint, fontFamily: FONTS.sans, margin: 0, fontStyle: 'italic' }}>
          {L.research_not_available}
        </p>
      </Section>
    );
  }

  // Try to split into sections
  const rawSections = cleanIntel.split(/^## /m).filter(Boolean);
  const sections = rawSections.filter((s: string) => /^\d+\./.test(s.trim()));

  if (sections.length > 0) {
    return (
      <Section title={L.section_research_deep_dive} accent={SECTION_ACCENTS.researchDeepDive} count={`${sections.length} ${L.count_sections}`} feedbackNode={feedbackNode} market={market}>
        {sections.map((section: string, i: number) => {
          const lines = section.split('\n');
          const heading = lines[0].trim();
          const body = lines.slice(1).join('\n').trim();
          return <DeepDiveSubsection key={i} heading={heading} body={body} citations={citations} onCitationClick={onCitationClick} defaultOpen={i === 0} />;
        })}
      </Section>
    );
  }

  // Fallback: render as truncated prose
  return (
    <Section title={L.section_research_deep_dive} accent={SECTION_ACCENTS.researchDeepDive} feedbackNode={feedbackNode} market={market}>
      <Trunc lines={10} expanded={expanded} onToggle={() => setExpanded(e => !e)}>
        <div style={{ fontSize: 16, lineHeight: 1.7, color: COLORS.secondary, fontFamily: FONTS.sans }}>
          <IntelMarkdown text={cleanIntel} citations={citations} onCitationClick={onCitationClick} />
        </div>
      </Trunc>
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Value Pyramid                                             */
/* ------------------------------------------------------------------ */

export function formatPyramidSource(source: unknown):
  | { kind: 'citation'; number: string }
  | { kind: 'text'; label: string; full: string }
  | null {
  if (source == null) return null;
  const raw = String(source).trim();
  if (!raw) return null;

  // Match an explicit bracketed citation ("[4]") or a bare short citation number ("4"),
  // without mistaking years ("FY2026") or report numbers ("Pillar 3") for citations.
  const bracketMatch = raw.match(/\[(\d{1,3})\]/);
  if (bracketMatch) return { kind: 'citation', number: bracketMatch[1] };
  const bareNumMatch = raw.match(/^(\d{1,3})$/);
  if (bareNumMatch) return { kind: 'citation', number: bareNumMatch[1] };

  const cleaned = raw.replace(/\s+[—–-]\s+https?:\/\/\S+$/i, '').trim() || raw;
  const label = cleaned.length > 40 ? cleaned.slice(0, 40) + '…' : cleaned;
  return { kind: 'text', label, full: raw };
}

function PyramidItem({ item, field, color }: { item: any; field: string; color: string }) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const headline = item[field] || item.objective || item.strategy || item.initiative || '';
  const source = item.source || item.evidence_source || null;
  const talkTrack = item.talk_track || '';
  useEffect(() => {
    if (!popoverOpen) return;
    const handler = (e: MouseEvent) => {
      if (popoverRef.current?.contains(e.target as Node)) return;
      if (toggleRef.current?.contains(e.target as Node)) return;
      setPopoverOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [popoverOpen]);

  const parsedSource = formatPyramidSource(source);
  const sourceNode = parsedSource && (
    parsedSource.kind === 'citation' ? (
      <span style={{ fontSize: 11, color: COLORS.faint, fontFamily: FONTS.sans }}>
        · [{parsedSource.number}]
      </span>
    ) : (
      <span style={{
        fontSize: 11, color: COLORS.faint, fontFamily: FONTS.sans,
        maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }} title={parsedSource.full}>
        · {parsedSource.label}
      </span>
    )
  );

  return (
    <div style={{ marginBottom: 8, position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, paddingTop: 6 }}>
        <span style={{
          flexShrink: 0,
          width: 6, height: 6,
          borderRadius: '50%',
          background: color,
          marginTop: 7,
        }} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, flexWrap: 'wrap' }}>
            <span style={{
              fontSize: 15, fontWeight: 600, color: COLORS.body,
              fontFamily: FONTS.sans, lineHeight: 1.5,
            }}>
              {headline}
            </span>
            {sourceNode}
            {talkTrack && (
              <button
                ref={toggleRef}
                onClick={(e) => { e.stopPropagation(); setPopoverOpen(o => !o); }}
                style={{
                  flexShrink: 0, marginTop: 2, marginLeft: 4, padding: 2,
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: COLORS.faint, display: 'inline-flex', alignItems: 'center',
                  borderRadius: 4,
                }}
              >
                <svg width="15" height="15" viewBox="0 0 16 16"
                  fill="none" stroke="currentColor" strokeWidth="1.5"
                >
                  <circle cx="8" cy="8" r="7" />
                  <line x1="8" y1="7" x2="8" y2="11" />
                  <circle cx="8" cy="5" r="0.5" fill="currentColor" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {talkTrack && popoverOpen && (
        <div
          ref={popoverRef}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: '100%',
            left: 14,
            zIndex: 50,
            background: 'var(--brief-card)',
            border: `1px solid ${COLORS.border}`,
            borderRadius: 6,
            padding: '12px 14px',
            fontSize: 14,
            color: COLORS.secondary,
            lineHeight: 1.65,
            fontFamily: FONTS.sans,
            boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
            minWidth: 280,
            maxWidth: 400,
            marginTop: 4,
          }}
        >
          {talkTrack}
        </div>
      )}
    </div>
  );
}

function ValuePyramidSection({ pyramid, feedbackNode, market }: { pyramid: any; feedbackNode?: React.ReactNode; market?: string | null }) {
  const L = getLabels(market);
  if (!pyramid) return null;
  const objectives = pyramid.corporate_objectives || [];
  const strategies = pyramid.business_strategies || [];
  const initiatives = pyramid.targeted_initiatives || [];
  if (!objectives.length && !strategies.length && !initiatives.length) return null;

  const totalItems = objectives.length + strategies.length + initiatives.length;

  const layers: { label: string; color: string; items: any[]; field: string; indent: number }[] = [
    { label: 'CORPORATE OBJECTIVES', color: '#6366f1', items: objectives, field: 'objective', indent: 0 },
    { label: 'BUSINESS STRATEGIES', color: '#8b5cf6', items: strategies, field: 'strategy', indent: 48 },
    { label: 'TARGETED INITIATIVES', color: '#a78bfa', items: initiatives, field: 'initiative', indent: 96 },
  ];

  return (
    <Section title={L.section_value_pyramid} accent={SECTION_ACCENTS.valuePyramid} count={`${totalItems} ${L.count_items}`} feedbackNode={feedbackNode} market={market}>
      {layers.map((layer, li) => {
        if (layer.items.length === 0) return null;
        return (
          <div key={li} style={{ marginBottom: 12, paddingLeft: layer.indent }}>
            <div style={{
              fontSize: 12, fontWeight: 700, color: layer.color,
              textTransform: 'uppercase', letterSpacing: '0.06em',
              marginBottom: 12, fontFamily: FONTS.sans,
              paddingBottom: 6, borderBottom: `2px solid ${layer.color}`,
            }}>
              {layer.label}
            </div>
            {layer.items.map((item: any, i: number) => (
              <PyramidItem key={i} item={item} field={layer.field} color={layer.color} />
            ))}
          </div>
        );
      })}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Job Signals                                               */
/* ------------------------------------------------------------------ */

// Client-side safety net: exclude job signals from known third-party domains
const EXCLUDED_JOB_SIGNAL_DOMAINS = [
  'figma.com', 'ixdf.com', 'interaction-design.org', 'coursera.com',
  'udemy.com', 'pluralsight.com', 'designjobs.careers', 'dribbble.com',
  'behance.net', 'medium.com', 'substack.com', 'dev.to',
  'techcrunch.com', 'wired.com', 'fastcompany.com',
  'uxdesign.cc', 'smashingmagazine.com', 'nngroup.com',
];

function isExcludedJobSignalUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return EXCLUDED_JOB_SIGNAL_DOMAINS.some(d => hostname === d || hostname.endsWith('.' + d));
  } catch { return false; }
}

function JobSignalsSection({ pov, market }: { pov: any; market?: string | null }) {
  const signals = pov?.job_signals;
  const extracted = pov?.job_signals_extracted;
  const hasExtracted = extracted && (extracted.signals?.length > 0 || extracted.roles?.length > 0);
  const design = (signals?.design_tool_signals || []).filter((s: any) => !isExcludedJobSignalUrl(s?.link));
  const other = (signals?.other_signals || []).filter((s: any) => !isExcludedJobSignalUrl(s?.link));
  const signalCount = (hasExtracted ? (extracted.signals?.length || 0) : 0) + design.length + other.length;
  const L = getLabels(market);

  if (!hasExtracted && design.length === 0 && other.length === 0) return null;

  return (
    <Section title={L.section_job_signals} accent={SECTION_ACCENTS.jobSignals} count={signalCount > 0 ? `${signalCount} ${L.count_signals}` : undefined} market={market}>
      {/* Extracted signals */}
      {hasExtracted && extracted.signals?.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          {extracted.signals.map((s: any, i: number) => {
            const catColor = SIGNAL_CATEGORY_COLOURS[s.category] || SECTION_ACCENTS.jobSignals;
            return (
              <div key={i} style={{
                padding: '10px 0 10px 12px',
                borderBottom: `1px solid ${COLORS.borderLight}`,
                borderLeft: `3px solid ${catColor}`,
                marginBottom: 4,
              }}>
                {s.category && (
                  <span style={{
                    display: 'inline-block', fontSize: 10, padding: '2px 8px',
                    borderRadius: 10, marginBottom: 6,
                    background: catColor + '18', color: catColor,
                    fontWeight: 600, letterSpacing: '0.04em', fontFamily: FONTS.sans,
                  }}>
                    {formatCategoryLocalized(s.category, market)}
                  </span>
                )}
                <div style={{ fontSize: 16, color: COLORS.body, fontFamily: FONTS.sans, lineHeight: 1.5 }}>
                  {s.signal}
                </div>
                {s.jobs?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    {s.jobs.slice(0, 3).map((job: any, j: number) => {
                      const title = typeof job === 'string' ? job : (job?.title || String(job));
                      const url = typeof job === 'object' ? (job?.url || job?.link) : null;
                      return url ? (
                        <a key={j} href={url} target="_blank" rel="noopener noreferrer" style={{
                          fontSize: 11, color: COLORS.purple, fontFamily: FONTS.sans,
                          textDecoration: 'underline', textDecorationStyle: 'dashed' as const,
                        }}>
                          {title} {'\u2197'}
                        </a>
                      ) : (
                        <span key={j} style={{ fontSize: 11, color: COLORS.tertiary, fontFamily: FONTS.sans }}>
                          {title}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Legacy design tool signals */}
      {design.length > 0 && design.map((s: any, i: number) => (
        <div key={`d-${i}`} style={{
          padding: '10px 0',
          borderBottom: `1px solid ${COLORS.borderLight}`,
        }}>
          <div style={{ fontSize: 16, fontWeight: 500, color: COLORS.body, fontFamily: FONTS.sans }}>
            {s?.role_title}
            {s?.link && (
              <a href={s.link} target="_blank" rel="noopener noreferrer"
                style={{
                  marginLeft: 8, color: COLORS.purple, fontSize: 12,
                  textDecoration: 'underline dashed',
                }}>
                View <span style={{ fontSize: 10 }}>{'\u2197'}</span>
              </a>
            )}
          </div>
          {s?.why_relevant && <div style={{ fontSize: 15, color: COLORS.secondary, marginTop: 4, fontFamily: FONTS.sans }}>{s.why_relevant}</div>}
        </div>
      ))}

      {/* Other signals */}
      {other.length > 0 && other.map((s: any, i: number) => (
        <div key={`o-${i}`} style={{
          padding: '10px 0',
          borderBottom: `1px solid ${COLORS.borderLight}`,
        }}>
          <div style={{ fontSize: 16, fontWeight: 500, color: COLORS.body, fontFamily: FONTS.sans }}>
            {s?.role_title}
            {s?.link && (
              <a href={s.link} target="_blank" rel="noopener noreferrer"
                style={{
                  marginLeft: 8, color: COLORS.purple, fontSize: 12,
                  textDecoration: 'underline dashed',
                }}>
                View <span style={{ fontSize: 10 }}>{'\u2197'}</span>
              </a>
            )}
          </div>
          {s?.signal && <div style={{ fontSize: 15, color: COLORS.secondary, marginTop: 4, fontFamily: FONTS.sans }}>{s.signal}</div>}
        </div>
      ))}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Digital Products                                          */
/* ------------------------------------------------------------------ */

function DigitalProductsSection({ pov, market }: { pov: any; market?: string | null }) {
  const products = pov?.digital_products || [];
  if (products.length === 0) return null;
  const L = getLabels(market);

  return (
    <Section title={L.section_digital_products} accent={SECTION_ACCENTS.digitalProducts} count={`${products.length} ${L.count_products}`} market={market}>
      {products.map((p: any, i: number) => {
        const platforms: string[] = Array.isArray(p?.platforms)
          ? p.platforms
          : p?.platform
            ? p.platform.split(/[,/·•]+/).map((s: string) => s.trim()).filter(Boolean)
            : p?.type ? [p.type] : [];

        return (
          <DataRow
            key={i}
            accent={SECTION_ACCENTS.digitalProducts}
            title={p?.product || p?.name || 'Product'}
          >
            <div style={{ fontFamily: FONTS.sans }}>{p?.description || '\u2014'}</div>
            {p?.significance && (
              <div style={{ fontSize: 12, color: COLORS.tertiary, marginTop: 2, fontFamily: FONTS.sans }}>{p.significance}</div>
            )}
            {platforms.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {platforms.map((plat: string, pi: number) => (
                  <span key={pi} style={{
                    fontSize: 11, padding: '2px 8px', borderRadius: 10,
                    background: SECTION_ACCENTS.digitalProducts + '18',
                    color: SECTION_ACCENTS.digitalProducts,
                    border: `1px solid ${SECTION_ACCENTS.digitalProducts}30`,
                    fontWeight: 500, fontFamily: FONTS.sans,
                  }}>
                    {plat}
                  </span>
                ))}
              </div>
            )}
          </DataRow>
        );
      })}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Who to Contact                                            */
/* ------------------------------------------------------------------ */

function LinkedInIcon({ url, onClick }: { url: string; onClick?: (e: React.MouseEvent) => void }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer"
      onClick={onClick}
      style={{ opacity: 0.45, display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="24" height="24" rx="4" fill="#0A66C2"/>
        <path d="M7.5 9.5H5V18.5H7.5V9.5Z" fill="white"/>
        <circle cx="6.25" cy="6.75" r="1.5" fill="white"/>
        <path d="M18.5 18.5H16V13.75C16 12.5 15.25 11.75 14.25 11.75C13.25 11.75 12.5 12.5 12.5 13.75V18.5H10V9.5H12.5V10.75C13 9.75 14 9.25 15 9.25C16.75 9.25 18.5 10.5 18.5 13.25V18.5Z" fill="white"/>
      </svg>
    </a>
  );
}

function PresenceDot({ level }: { level: string }) {
  const bg = level === 'high' ? '#059669'
    : level === 'medium' ? '#ca8a04'
    : 'var(--color-border-secondary, #d6d3d1)';
  return <span style={{ width: 6, height: 6, borderRadius: '50%', background: bg, display: 'inline-block', flexShrink: 0 }} />;
}

function ContactCard({ contact, market }: { contact: any; market?: string | null }) {
  const [open, setOpen] = useState(false);
  const tier = contact?.tier || 'coach';
  const isEB = tier === 'eb' || tier === 'EB';
  const isDeparted = !!contact?.departure_signal;
  const presenceLevel = contact?.public_presence?.presence_level || contact?.presence_level || 'none';
  const fnLabel = (contact?.function || '').replace(/^./, (c: string) => c.toUpperCase());
  const L = getLabels(market);
  const presenceLabel = (() => {
    const key = `presence_${presenceLevel.toLowerCase()}` as LabelKey;
    return L[key] || presenceLevel.replace(/^./, (c: string) => c.toUpperCase());
  })();

  // Derive personal signals: signals not already captured in outreach_context
  const oc = contact?.outreach_context || '';
  const signals: Array<{ type: string; description: string; source?: string }> = contact?.public_presence?.signals || contact?.signals || [];
  const distinctSignals = signals.filter(s =>
    s?.description && !oc.toLowerCase().includes(s.description.slice(0, 40).toLowerCase())
  ).slice(0, 2);

  // Signal source labels for footer (e.g. "NRF 2026 · LinkedIn active")
  const sourceLabels: string[] = [];
  for (const s of signals.slice(0, 3)) {
    if (s?.type === 'talk' || s?.type === 'conference') {
      const label = s.description?.match(/\b(?:NRF|CES|MWC|SXSW|Shoptalk|Config|Web Summit|re:Invent)\s*\d{4}/i)?.[0];
      if (label) sourceLabels.push(label);
    }
  }
  if (presenceLevel === 'high' || presenceLevel === 'medium') sourceLabels.push(L.footer_linkedin_active);
  const footerSources = [...new Set(sourceLabels)].slice(0, 3);

  return (
    <div style={{
      border: `0.5px solid ${COLORS.border}`,
      borderRadius: 10,
      background: 'var(--brief-card)',
      marginBottom: 8,
      overflow: 'hidden',
    }}>
      {/* Header — always visible, clickable to expand */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onKeyDown={event => activateDisclosure(event, () => setOpen(o => !o))}
        onClick={() => setOpen(o => !o)}
        style={{
          padding: '12px 16px',
          cursor: 'pointer',
          display: 'flex', alignItems: 'flex-start', gap: 10,
        }}
      >
        {/* Avatar */}
        <div style={{
          width: 36, height: 36, borderRadius: '50%',
          background: isDeparted ? 'var(--brief-surface)' : isEB ? 'var(--badge-indigo-bg)' : 'var(--badge-indigo-bg)',
          color: isDeparted ? '#a8a29e' : isEB ? 'var(--badge-indigo-text, #1e40af)' : 'var(--badge-indigo-text, #3730a3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 14, fontWeight: 600, fontFamily: FONTS.sans, flexShrink: 0,
          marginTop: 2,
        }}>
          {(contact?.name || '?').split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase()}
        </div>

        {/* Name + meta */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 15, fontWeight: 600, color: COLORS.heading, fontFamily: FONTS.sans }}>
              {contact?.name}
            </span>
            <TierBadge tier={tier} />
            {isDeparted && (
              <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 3, background: 'var(--badge-red-bg)', color: 'var(--badge-red-text)', fontWeight: 600, fontFamily: FONTS.sans }}>
                {L.contact_departed}
              </span>
            )}
            {contact?.url && (
              <LinkedInIcon url={contact.url} onClick={e => e.stopPropagation()} />
            )}
          </div>
          <div style={{ fontSize: 13, color: COLORS.tertiary, fontFamily: FONTS.sans, marginTop: 2 }}>
            {contact?.title}{fnLabel ? ` · ${fnLabel}` : ''}
          </div>
          {/* Meta row: presence + email */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <PresenceDot level={presenceLevel} />
            <span style={{ fontSize: 12, color: COLORS.tertiary, fontFamily: FONTS.sans }}>
              {presenceLabel}
            </span>
            <span style={{ fontSize: 12, color: COLORS.faint }}>·</span>
            <span style={{ fontSize: 12, color: contact?.email ? COLORS.secondary : COLORS.faint, fontFamily: FONTS.sans }}>
              {contact?.email || L.contact_no_email}
            </span>
          </div>
        </div>

        {/* Chevron */}
        <div style={{
          width: 22, height: 22, borderRadius: 5,
          background: open ? 'var(--badge-indigo-bg)' : 'var(--brief-surface)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, marginTop: 6,
          transition: 'background 0.15s',
        }}>
          <svg width="10" height="10" viewBox="0 0 10 10" style={{
            transform: open ? 'rotate(180deg)' : 'rotate(-90deg)',
            transition: 'transform 0.18s',
          }}>
            <path d="M2 3.5L5 6.5L8 3.5" stroke={open ? '#4361ee' : '#78716c'} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </div>

      {/* Body — expanded only */}
      {open && (
        <div style={{ padding: '0 16px 16px 62px', borderTop: `1px solid ${COLORS.border}` }}>
          {/* Outreach context — rendered ONCE */}
          {oc && (
            <div style={{ marginTop: 12, marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: COLORS.faint, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4, fontFamily: FONTS.sans }}>
                {L.contact_outreach_context}
              </div>
              <div style={{ fontSize: 14, lineHeight: 1.65, color: COLORS.body, fontFamily: FONTS.sans }}>
                {oc}
              </div>
            </div>
          )}

          {/* Briefing bullets */}
          {contact?.briefing_bullets?.length > 0 && (
            <ul style={{ paddingLeft: 18, margin: '0 0 12px 0' }}>
              {contact.briefing_bullets.map((b: string, i: number) => (
                <li key={i} style={{ fontSize: 13, marginBottom: 4, color: COLORS.secondary, lineHeight: 1.55, fontFamily: FONTS.sans }}>{b}</li>
              ))}
            </ul>
          )}

          {/* Personal signal block — only if distinct signals exist */}
          {distinctSignals.length > 0 && (
            <div style={{
              borderLeft: '3px solid #059669', paddingLeft: 12,
              marginBottom: 12, padding: '8px 12px',
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4, fontFamily: FONTS.sans }}>
                {L.contact_personal_signal}
              </div>
              {distinctSignals.map((s, i) => (
                <div key={i} style={{ fontSize: 13, color: COLORS.body, lineHeight: 1.55, fontFamily: FONTS.sans }}>
                  {s.description}
                </div>
              ))}
            </div>
          )}

          {/* Angle block */}
          {contact?.recommended_angle && (
            <div style={{
              borderLeft: '3px solid #7c3aed', paddingLeft: 12,
              marginBottom: 12, padding: '8px 12px',
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4, fontFamily: FONTS.sans }}>
                {L.contact_angle}
              </div>
              <div style={{ fontSize: 13, color: COLORS.body, lineHeight: 1.55, fontFamily: FONTS.sans }}>
                {contact.recommended_angle}
              </div>
            </div>
          )}

          {/* Footer — email + signal sources */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, flexWrap: 'wrap', gap: 8 }}>
            <div>
              {contact?.email && (
                <span style={{ fontSize: 12, padding: '3px 8px', borderRadius: 4, background: 'var(--badge-green-bg)', color: 'var(--badge-green-text)', fontFamily: FONTS.sans }}>{contact.email}</span>
              )}
            </div>
            {footerSources.length > 0 && (
              <span style={{ fontSize: 12, color: COLORS.faint, fontFamily: FONTS.sans }}>
                {footerSources.join(' · ')}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ContactsSection({ personas, hooksData, feedbackNode, market }: { personas: any; hooksData?: any; feedbackNode?: React.ReactNode; market?: string | null }) {
  const matrix = personas?.matrix;
  if (!matrix) return null;
  const L = getLabels(market);

  // Build hooks lookup
  const hooksLookup = new Map<string, any>();
  if (hooksData?.contacts) {
    for (const hc of hooksData.contacts) {
      if (hc?.name) hooksLookup.set(hc.name.toLowerCase(), hc);
    }
  }

  // Collect all contacts, sorted: EBs first, then Champions, then Coaches
  const allContacts: any[] = [];
  for (const fn of ['design', 'engineering', 'product']) {
    for (const tier of ['eb', 'champion', 'coach']) {
      const contacts = matrix?.[fn]?.[tier];
      if (Array.isArray(contacts)) {
        for (const c of contacts) {
          const hookContact = c?.name ? hooksLookup.get(c.name.toLowerCase()) : null;
          allContacts.push({ ...c, ...hookContact, tier, function: fn });
        }
      }
    }
  }

  // Deduplicate by name (keep first/highest tier)
  const seen = new Set<string>();
  const unique = allContacts.filter(c => {
    const key = (c.name || '').toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Sort: EB first, then Champion, then Coach
  const tierOrder: Record<string, number> = { eb: 0, EB: 0, champion: 1, Champion: 1, coach: 2, Coach: 2 };
  unique.sort((a, b) => (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9));

  if (unique.length === 0) return null;

  const rfm = hooksData?.recommended_first_move || personas?.recommended_first_move;

  return (
    <Section
      title={L.section_contacts}
      accent={SECTION_ACCENTS.contacts}
      count={`${unique.length} ${L.count_contacts}`}
      feedbackNode={feedbackNode}
      market={market}
    >
      {rfm && (
        <div style={{
          borderLeft: '3px solid #7c3aed',
          padding: '12px 16px', marginBottom: 16,
          background: 'var(--badge-purple-bg)', borderRadius: '0 6px 6px 0',
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--badge-purple-text)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6, fontFamily: FONTS.sans }}>
            {L.contact_recommended_first_move}
          </div>
          <div style={{ fontWeight: 500, fontSize: 16, color: COLORS.body, fontFamily: FONTS.sans }}>
            {rfm.contact_name} {rfm.title ? `\u2014 ${rfm.title}` : ''}
          </div>
          {rfm.angle && <div style={{ color: COLORS.secondary, marginTop: 4, fontSize: 15, fontFamily: FONTS.sans }}>{rfm.angle}</div>}
          {rfm.rationale && <div style={{ color: COLORS.tertiary, fontSize: 12, marginTop: 4, fontFamily: FONTS.sans }}>{rfm.rationale}</div>}
        </div>
      )}

      {unique.map((c, i) => <ContactCard key={c?.name || i} contact={c} market={market} />)}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Key Executives                                            */
/* ------------------------------------------------------------------ */

const EXEC_QUOTES_SHOWN = 2;
const EXEC_FORMAT_LABEL: Record<string, string> = {
  podcast: 'Podcast', video: 'Video', talk: 'Talk', earnings_call: 'Earnings call', interview: 'Interview', article: 'Article',
};

function ExecChip({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return (
    <span style={{
      display: 'inline-block', padding: '1px 7px', borderRadius: 4, fontSize: 11, fontWeight: 500, lineHeight: '18px',
      fontFamily: FONTS.sans, whiteSpace: 'nowrap', background: 'transparent',
      border: `1px solid ${accent ? 'var(--accent)' : COLORS.border}`, color: accent ? COLORS.heading : COLORS.tertiary,
    }}>{children}</span>
  );
}

function ExecQuote({ q }: { q: any }) {
  const date = q?.date ? String(q.date).slice(0, 10) : null;
  const minute = Number.isInteger(q?.minute) ? ` · ~${q.minute} min` : '';
  return (
    <div style={{ padding: '10px 0', borderTop: `1px solid ${COLORS.borderLight}` }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        {q?.theme && <ExecChip>{q.theme}</ExecChip>}
        {q?.reason && <span style={{ fontSize: 13, color: COLORS.tertiary, fontFamily: FONTS.sans }}>{q.reason}</span>}
      </div>
      <div style={{ fontSize: 15, color: COLORS.body, lineHeight: 1.6, fontFamily: FONTS.sans, paddingLeft: 12, borderLeft: `2px solid ${COLORS.border}` }}>
        &ldquo;{q?.quote}&rdquo;
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 6, fontSize: 12, color: COLORS.tertiary, fontFamily: FONTS.sans }}>
        {date && <span>{date}</span>}
        <span>{EXEC_FORMAT_LABEL[q?.format] || 'Source'}{minute}</span>
        {q?.url && (
          <a href={q.url} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.secondary, display: 'inline-flex', alignItems: 'center', gap: 3, minWidth: 0, overflowWrap: 'anywhere' }}>
            {q?.source || 'Source'} <ExternalLink size={11} />
          </a>
        )}
        <ExecChip>{q?.verification === 'transcript' ? 'Transcript \u00B7 speaker inferred' : 'Quote verified in source'}</ExecChip>
      </div>
    </div>
  );
}

function ExecDeepDive({ dive }: { dive: any }) {
  const [open, setOpen] = useState(false);
  const quotes: any[] = Array.isArray(dive?.quotes) ? dive.quotes : [];
  const shown = open ? quotes : quotes.slice(0, EXEC_QUOTES_SHOWN);
  const more = quotes.length - EXEC_QUOTES_SHOWN;
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 4 }}>
        {dive?.role && <ExecChip accent>{dive.role}</ExecChip>}
        {dive?.match === 'closest' && dive?.role && <ExecChip>Closest to {dive.role}</ExecChip>}
      </div>
      {shown.map((q, i) => <ExecQuote key={i} q={q} />)}
      {more > 0 && (
        <button type="button" onClick={() => setOpen(o => !o)} style={{
          background: 'transparent', border: 'none', padding: '6px 0', cursor: 'pointer',
          fontSize: 13, color: COLORS.secondary, fontFamily: FONTS.sans,
        }}>
          {open ? 'Show fewer quotes' : `+ ${more} more relevant quote${more === 1 ? '' : 's'}`}
        </button>
      )}
    </div>
  );
}

function KeyExecutivesSection({ pov, market }: { pov: any; market?: string | null }) {
  const rows = mergeExecutives(pov);
  if (rows.length === 0) return null;
  const L = getLabels(market);
  const seller = pov?.exec_deep_dive?.seller;

  return (
    <Section title={L.section_key_executives} accent={SECTION_ACCENTS.keyExecutives} count={`${rows.length} ${L.count_found}`} market={market}>
      {rows.map(({ exec, dive }, i) => (
        <DataRow
          key={i}
          accent={SECTION_ACCENTS.keyExecutives}
          title={exec?.name || 'Unknown'}
          subtitle={exec?.title}
        >
          {(exec?.significance || exec?.relevance || exec?.description || !dive) && (
            <div>{exec?.significance || exec?.relevance || exec?.description || '\u2014'}</div>
          )}
          {dive && <ExecDeepDive dive={dive} />}
        </DataRow>
      ))}
      {seller && rows.some(r => r.dive) && (
        <div style={{ fontSize: 12, color: COLORS.tertiary, fontFamily: FONTS.sans, padding: '10px 0 2px 17px' }}>
          Public quotes from interviews, talks and podcasts, picked for {seller} relevance. Check each before using it.
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Technology Partnerships                                   */
/* ------------------------------------------------------------------ */

function TechPartnersSection({ pov, market }: { pov: any; market?: string | null }) {
  const partners = pov?.technology_partnerships || [];
  console.log('[BriefView] partners:', partners.length);
  if (partners.length === 0) return null;
  const L = getLabels(market);

  return (
    <Section title={L.section_tech_partners} accent={SECTION_ACCENTS.techPartners} count={`${partners.length} ${L.count_partners}`} market={market}>
      {partners.map((p: any, i: number) => (
        <DataRow
          key={i}
          accent={SECTION_ACCENTS.techPartners}
          title={p?.partner || 'Partner'}
        >
          <div>{p?.details || '\u2014'}</div>
        </DataRow>
      ))}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Proof Points                                              */
/* ------------------------------------------------------------------ */

function ProofPointsSection({ pov }: { pov: any }) {
  const points = pov?.proof_points || [];
  if (points.length === 0) return null;

  return (
    <Section title="Proof Points" accent={COLORS.faint} count={`${points.length} found`}>
      {points.map((pp: any, i: number) => (
        <div key={i} style={{
          padding: '12px 0',
          borderBottom: `1px solid ${COLORS.borderLight}`,
        }}>
          <div style={{ fontSize: 12, color: COLORS.tertiary, fontFamily: FONTS.sans }}>{pp?.reference}</div>
          {pp?.quote_or_stat && (
            <div style={{
              fontSize: 17, fontStyle: 'italic', color: COLORS.body,
              fontFamily: FONTS.serif, marginTop: 4, lineHeight: 1.5,
            }}>
              &ldquo;{pp.quote_or_stat}&rdquo;
            </div>
          )}
          {pp?.why_relevant && (
            <div style={{ fontSize: 15, color: COLORS.secondary, marginTop: 4, fontFamily: FONTS.sans }}>{pp.why_relevant}</div>
          )}
        </div>
      ))}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Section: Sources                                                   */
/* ------------------------------------------------------------------ */

function SourcesSection({ pov, market }: { pov: any; market?: string | null }) {
  const _L = getLabels(market);
  const allSources = pov?.sources_used || [];
  const cleanSources = allSources.filter((s: any) => {
    const url = typeof s === 'string' ? s : (s?.url || '');
    const title = typeof s === 'string' ? '' : (s?.source || s?.title || '');
    if (url.length > 200) return false;
    return !isNoisySource(url, title);
  });

  if (cleanSources.length === 0) return null;

  return (
    <Section title={_L.section_sources} accent={COLORS.faint} count={`${cleanSources.length} ${_L.count_sources}`} market={market}>
      {cleanSources.map((s: any, i: number) => {
        const url = typeof s === 'string' ? s : (s?.url || '');
        const sourceTitle = typeof s === 'string' ? '' : (s?.source || s?.title || '');
        const publishedDate = typeof s === 'string' ? '' : (s?.published_date || '');
        const label = sourceTitle && sourceTitle !== 'Research source'
          ? (sourceTitle.length > 60 ? sourceTitle.slice(0, 57) + '…' : sourceTitle)
          : url ? (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } })()
          : '';
        const displayLabel = label || `${_L.sources_source_n} ${i + 1}`;
        return (
          <div key={i} style={{
            fontSize: 13, padding: '6px 0',
            borderBottom: `1px solid ${COLORS.borderLight}`,
            fontFamily: FONTS.sans,
          }}>
            <span style={{ color: COLORS.faint, marginRight: 6 }}>[{i + 1}]</span>
            {url.startsWith('http') ? (
              <a href={url} target="_blank" rel="noopener noreferrer"
                style={{ color: COLORS.purple, textDecoration: 'none' }}>
                {displayLabel} <span style={{ fontSize: 10 }}>{'\u2197'}</span>
              </a>
            ) : (
              <span style={{ color: COLORS.secondary }}>{displayLabel}</span>
            )}
            {publishedDate && (
              <span style={{ color: COLORS.tertiary, fontSize: 12, marginLeft: 6 }}>
                {'\u00b7'} {publishedDate}
              </span>
            )}
          </div>
        );
      })}
    </Section>
  );
}

/* ------------------------------------------------------------------ */
/*  Run History                                                        */
/* ------------------------------------------------------------------ */

export function BriefContent({ pov, personas, hooksData, valuePyramid, userRole, market, revenueHeadline, citationsSuspended = false }: {
  pov: any; personas: any; hooksData?: any; valuePyramid?: any;
  userRole?: string;
  market?: string | null;
  revenueHeadline?: string | null;
  citationsSuspended?: boolean;
}) {
  const allSources = pov?.sources_used || [];
  const sectionBrief = readSectionBrief(pov?.section_brief);
  const labels = getLabels(market);
  void ProofPointsSection; // Retained but removed from render tree (2026-04-01 reframe)

  const [citationTooltip, setCitationTooltip] = useState<{
    source: any; index: number; x: number; y: number; snippet?: string | null;
  } | null>(null);

  // Close popover on Escape key
  useEffect(() => {
    if (!citationTooltip) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setCitationTooltip(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [citationTooltip]);

  const handleCitationClick = (index: number, source: any, event: React.MouseEvent) => {
    if (!source) return;
    const rect = (event.target as HTMLElement).getBoundingClientRect();
    const url = typeof source === 'string' ? source : (source?.url || source?.source || '');
    const snippet = extractSnippet(pov?.distilled_intel, url);
    setCitationTooltip({ source, index, x: rect.left, y: rect.bottom, snippet });
  };

  const onCitationClick = (i: number, src: any, e: React.MouseEvent) => handleCitationClick(i, src, e);

  useEffect(() => {
    if (citationsSuspended) setCitationTooltip(null);
  }, [citationsSuspended]);

  return (
    <>
      {/* 1. ICP Fit (manager/admin only) */}
      {(userRole === 'manager' || userRole === 'admin') && (
        <IcpSection pov={pov} sources={allSources} onCitationClick={onCitationClick} market={market} />
      )}

      {sectionBrief ? <SectionBrief packet={sectionBrief} citationsSuspended={citationsSuspended}
        legacySources={allSources} legacyResearchGaps={pov?.research_gaps}
        legacySnippet={url => extractSnippet(pov?.distilled_intel, url, true)} sellerRecommendations={renderRelevance =>
        (pov?.why_figma?.primary_products ?? [])
          .filter((row: any) => /^(?:Figma Make|(?:Figma )?Advisory Services|FAS)$/i.test(row?.product?.trim()))
          .map((row: any, i: number) => <ProductItem key={i} product={row}
            citedRelevance={row.relevance ? renderRelevance(row.relevance) : undefined} />)
      } labels={{
        about: labels.section_about, organisation: 'Business structure', anything: labels.section_why_anything,
        now: labels.section_why_now, seller: labels.section_why_figma, pyramid: labels.section_value_pyramid,
        macro: labels.callout_macro_forces,
      }} /> : <>
      {/* 2. About */}
      <AboutSection pov={pov} sources={allSources} onCitationClick={onCitationClick} market={market} revenueHeadline={revenueHeadline} />

      <OrgStructureSection pov={pov} market={market} />

      {/* 3. Why Anything */}
      <WhyAnythingSection pov={pov} sources={allSources} onCitationClick={onCitationClick} market={market} />

      {/* 4. Why Now */}
      <WhyNowSection pov={pov} sources={allSources} onCitationClick={onCitationClick} market={market} />

      {/* 5. Why Figma */}
      <WhyFigmaSection pov={pov} sources={allSources} onCitationClick={onCitationClick} market={market} />
      </>}

      {sectionBrief && <OrgStructureSection pov={pov} market={market} />}

      {/* 5.5 Whitespace & Opportunity */}
      <WhitespaceSection pov={pov} market={market} />

      {/* 6. Value Pyramid */}
      {!sectionBrief && <ValuePyramidSection pyramid={valuePyramid} market={market} />}

      {/* 8. Digital Products */}
      <DigitalProductsSection pov={pov} market={market} />

      {/* 9. Who to Contact */}
      <ContactsSection personas={personas} hooksData={hooksData} market={market} />

      {/* 10. Job Signals */}
      <JobSignalsSection pov={pov} market={market} />

      {/* 11. Key Executives */}
      <KeyExecutivesSection pov={pov} market={market} />

      {/* 12. Technology Partnerships */}
      <TechPartnersSection pov={pov} market={market} />

      {/* 13. Research Deep Dive */}
      <ResearchDeepDiveSection pov={pov} sources={allSources} onCitationClick={onCitationClick} market={market} />

      {/* Proof Points — removed from spec (2026-04-01 reframe) */}

      {/* 14. Sources */}
      <SourcesSection pov={pov} market={market} />

      {/* Citation tooltip */}
      {citationTooltip && !citationsSuspended && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 999 }} onClick={() => setCitationTooltip(null)} />
          <CitationTooltip tooltip={citationTooltip} />
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Main BriefView page                                                */
/* ------------------------------------------------------------------ */
