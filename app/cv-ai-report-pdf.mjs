function pdfSafeText(value) {
    return String(value ?? '')
        .replace(/[’‘]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[—–]/g, '-')
        .replace(/…/g, '...')
        .replace(/\u00a0/g, ' ')
        .replace(/[^\x00-\xFF]/g, '');
}

function wrapText(text, font, fontSize, maxWidth) {
    const words = pdfSafeText(text).split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let line = '';
    words.forEach((word) => {
        const candidate = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
            line = candidate;
            return;
        }
        if (line) lines.push(line);
        line = '';
        for (const character of word) {
            const next = line + character;
            if (line && font.widthOfTextAtSize(next, fontSize) > maxWidth) {
                lines.push(line);
                line = character;
            } else {
                line = next;
            }
        }
    });
    if (line) lines.push(line);
    return lines;
}

function statusLabel(status) {
    if (status === 'valide') return 'VALIDE';
    if (status === 'a_ameliorer') return 'A AMELIORER';
    if (status === 'critique') return 'CRITIQUE';
    return 'NON VERIFIABLE';
}


async function createOdsCvAuditPdf(report, PDFLib) {
    const pdf = await PDFLib.PDFDocument.create();
    const regular = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    const bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    const pageSize = PDFLib.PageSizes.A4;
    const margin = 42;
    const width = pageSize[0] - margin * 2;
    const navy = PDFLib.rgb(0.105, 0.149, 0.231);
    const blue = PDFLib.rgb(0.255, 0.353, 0.486);
    const ink = PDFLib.rgb(0.13, 0.15, 0.18);
    const muted = PDFLib.rgb(0.36, 0.39, 0.44);
    const soft = PDFLib.rgb(0.973, 0.976, 0.980);
    const line = PDFLib.rgb(0.87, 0.89, 0.91);
    const greenSoft = PDFLib.rgb(0.94, 0.97, 0.95);
    const amberSoft = PDFLib.rgb(0.99, 0.97, 0.91);
    const neutralSoft = PDFLib.rgb(0.94, 0.95, 0.97);
    let page;
    let y;
    const pages = [];
    function newPage() {
        page = pdf.addPage(pageSize);
        pages.push(page);
        y = pageSize[1] - margin;
        page.drawRectangle({ x: margin, y: pageSize[1] - 25, width, height: 3, color: navy });
    }
    function wrapped(text, font, size, maxWidth) {
        return wrapText(String(text ?? ''), font, size, maxWidth);
    }
    function ensure(height) {
        if (y - height < margin + 18) newPage();
    }
    function paragraph(text, options = {}) {
        if (text === undefined || text === null || String(text).trim() === '') return;
        const size = options.size || 9;
        const font = options.bold ? bold : regular;
        const indent = options.indent || 0;
        const lines = wrapped(text, font, size, width - indent - 4);
        const height = lines.length * (size + 3) + (options.before || 0) + (options.after || 0);
        ensure(Math.min(height, pageSize[1] - margin * 2));
        y -= options.before || 0;
        lines.forEach((value) => {
            if (y < margin + 18) newPage();
            page.drawText(value, { x: margin + indent, y, size, font, color: options.color || ink });
            y -= size + 3;
        });
        y -= options.after || 0;
    }
    function section(title) {
        ensure(29);
        y -= 8;
        page.drawText(pdfSafeText(String(title).toLocaleUpperCase('fr-FR')), {
            x: margin, y, size: 10.5, font: bold, color: navy
        });
        y -= 6;
        page.drawLine({ start: { x: margin, y }, end: { x: margin + width, y }, thickness: 0.7, color: line });
        y -= 11;
    }
    function bulletList(items, opts = {}) {
        if (!Array.isArray(items) || !items.length) {
            paragraph(opts.empty || 'Aucun élément renseigné.', { size: 8, color: muted, indent: 5 });
            return;
        }
        items.forEach((item) => {
            const value = typeof item === 'string' ? item :
                (item && typeof item === 'object' ? [item.name, item.title, item.category].filter(Boolean).join(' — ') : String(item));
            paragraph('• ' + value, { size: opts.size || 8.5, indent: 5, after: 2 });
        });
    }
    function panel(title, body, options = {}) {
        const size = options.size || 8.5;
        const titleLines = wrapped(title, bold, 9, width - 24);
        const bodyLines = wrapped(body || 'Aucun élément renseigné.', regular, size, width - 24);
        const height = 12 + titleLines.length * 12 + bodyLines.length * (size + 3) + 10;
        ensure(height + 4);
        const top = y + 4;
        page.drawRectangle({ x: margin, y: top - height, width, height, color: options.background || soft, borderColor: options.border || line, borderWidth: 0.7 });
        let textY = top - 15;
        titleLines.forEach((value) => {
            page.drawText(value, { x: margin + 12, y: textY, size: 9, font: bold, color: navy });
            textY -= 12;
        });
        bodyLines.forEach((value) => {
            page.drawText(value, { x: margin + 12, y: textY, size, font: regular, color: ink });
            textY -= size + 3;
        });
        y = top - height - 8;
    }
    function twoColumnCards(leftTitle, leftItems, rightTitle, rightItems) {
        const colGap = 10;
        const colWidth = (width - colGap) / 2;
        const makeLines = (items) => (Array.isArray(items) ? items : []).flatMap((item) =>
            wrapped('• ' + (typeof item === 'string' ? item : String(item?.text || item?.name || '')), regular, 8, colWidth - 18));
        const leftLines = makeLines(leftItems);
        const rightLines = makeLines(rightItems);
        const leftTitleLines = wrapped(leftTitle, bold, 8.5, colWidth - 18);
        const rightTitleLines = wrapped(rightTitle, bold, 8.5, colWidth - 18);
        const rows = Math.max(leftLines.length, rightLines.length, 1);
        const height = 17 + Math.max(leftTitleLines.length, rightTitleLines.length) * 11 + rows * 11 + 10;
        ensure(height + 4);
        const top = y + 3;
        [0, 1].forEach((index) => {
            const x = margin + index * (colWidth + colGap);
            page.drawRectangle({ x, y: top - height, width: colWidth, height, color: index ? amberSoft : greenSoft, borderColor: line, borderWidth: 0.7 });
            const titleLines = index ? rightTitleLines : leftTitleLines;
            const itemLines = index ? rightLines : leftLines;
            let textY = top - 15;
            titleLines.forEach((value) => {
                page.drawText(value, { x: x + 9, y: textY, size: 8.5, font: bold, color: navy });
                textY -= 11;
            });
            itemLines.forEach((value) => {
                page.drawText(value, { x: x + 9, y: textY, size: 8, font: regular, color: ink });
                textY -= 11;
            });
            if (!itemLines.length) page.drawText('Aucun élément renseigné.', { x: x + 9, y: textY, size: 8, font: regular, color: muted });
        });
        y = top - height - 8;
    }

    const generated = report.generated_at || report.generatedAt || Date.now();
    const date = new Date(generated);
    const dateLabel = Number.isNaN(date.getTime()) ? 'Non renseignée' : date.toLocaleDateString('fr-FR');
    newPage();
    page.drawText('AUDIT QUALITATIF DE CANDIDATURE', { x: margin, y, size: 16, font: bold, color: navy });
    y -= 22;
    page.drawText('CONCOURS ODS — CV D’INTRODUCTION RAEP', { x: margin, y, size: 9, font: bold, color: blue });
    y -= 15;
    page.drawText('Date du diagnostic : ' + dateLabel + '   |   Version : ' + pdfSafeText(report.version_label || report.version_number || 'Non renseignée'), {
        x: margin, y, size: 7.5, font: regular, color: muted
    });
    y -= 15;
    panel('Synthèse du diagnostic qualitatif', report.overall_diagnostic || report.overall_comment || 'Aucune synthèse générale renseignée.');
    if (report.limitations) paragraph('Limites de l’analyse : ' + report.limitations, { size: 8, color: muted, after: 4 });
    paragraph('Document préparatoire : aucune note, aucun classement et aucune décision automatique. La décision et l’accompagnement relèvent de l’Officier Guide.', {
        size: 7.5, color: muted, after: 3
    });
    twoColumnCards('Points forts à capitaliser', report.strengths, 'Points de vigilance', report.vigilance_points);

    section('Diagnostic détaillé par axe');
    const axes = Array.isArray(report.methodology_alignment) ? report.methodology_alignment : [];
    if (!axes.length) paragraph('Aucun axe de diagnostic renseigné.', { size: 8, color: muted });
    axes.forEach((axis) => {
        const status = ({ conforme: 'CONFORME', partiel: 'PARTIEL', a_travailler: 'À TRAVAILLER', non_verifiable: 'NON VÉRIFIABLE' })[axis.status] || 'NON VÉRIFIABLE';
        const body = [axis.observation, axis.evidence ? 'Éléments relevés : ' + axis.evidence : ''].filter(Boolean).join('\n');
        const lines = wrapped(body || 'Aucune observation renseignée.', regular, 8.3, width - 26);
        const titleLines = wrapped(axis.requirement || 'Axe de diagnostic', bold, 9.2, width - 130);
        const height = 12 + titleLines.length * 12 + lines.length * 11 + 12;
        ensure(height + 3);
        const top = y + 3;
        page.drawRectangle({ x: margin, y: top - height, width, height, color: PDFLib.rgb(1, 1, 1), borderColor: line, borderWidth: 0.7 });
        let textY = top - 15;
        titleLines.forEach((value) => {
            page.drawText(value, { x: margin + 11, y: textY, size: 9.2, font: bold, color: navy });
            textY -= 12;
        });
        const badgeWidth = Math.max(56, bold.widthOfTextAtSize(status, 7));
        page.drawRectangle({ x: margin + width - badgeWidth - 18, y: top - 22, width: badgeWidth + 8, height: 13, color: neutralSoft });
        page.drawText(status, { x: margin + width - badgeWidth - 14, y: top - 18, size: 7, font: bold, color: blue });
        lines.forEach((value) => {
            page.drawText(value, { x: margin + 11, y: textY, size: 8.3, font: regular, color: ink });
            textY -= 11;
        });
        if (Array.isArray(axis.actions) && axis.actions.length) {
            textY -= 2;
            page.drawText('Actions / vigilance :', { x: margin + 11, y: textY, size: 7.8, font: bold, color: muted });
            textY -= 10;
            axis.actions.forEach((action) => {
                wrapped('• ' + action, regular, 7.8, width - 28).forEach((value) => {
                    page.drawText(value, { x: margin + 15, y: textY, size: 7.8, font: regular, color: muted });
                    textY -= 10;
                });
            });
        }
        y = top - height - 7;
    });

    section('Analyse qualitative des six piliers');
    (Array.isArray(report.six_pillars) ? report.six_pillars : []).forEach((pillar) => {
        paragraph(pillar.pillar || 'Pilier', { bold: true, color: navy, size: 9, before: 2 });
        paragraph('Éléments observés : ' + (pillar.evidence || 'Aucun élément explicite relevé.'), { size: 8.2, indent: 8 });
        paragraph('Appréciation des preuves : ' + (pillar.proof_level || 'Non précisée'), { size: 8, indent: 8, color: muted });
        paragraph('Piste de progression : ' + (pillar.recommendation || 'À préciser'), { size: 8.2, indent: 8, after: 3 });
    });
    if (report.career_coherence || report.visual_readability) {
        section('Parcours, posture et lisibilité');
        if (report.career_coherence) panel('Fil conducteur et posture d’officier en devenir', report.career_coherence);
        if (report.visual_readability) panel('Lisibilité et première lecture du CV', report.visual_readability);
    }
    if (Array.isArray(report.anonymity_alerts) && report.anonymity_alerts.length) {
        section('Contrôle de l’identité et des coordonnées');
        bulletList(report.anonymity_alerts.map((alert) => [alert.nature, alert.emplacement ? 'Emplacement : ' + alert.emplacement : ''].filter(Boolean).join(' — ')));
    }
    section('Préparation de l’échange oral');
    paragraph('Points à anticiper', { bold: true, color: navy, size: 9 });
    bulletList(report.oral_pitfalls);
    paragraph('Questions à poser au candidat', { bold: true, color: navy, size: 9, before: 4 });
    bulletList((Array.isArray(report.questions_to_candidate) ? report.questions_to_candidate : []).slice(0, 3));

    section('Plan d’action : propositions de reformulation');
    const proposals = Array.isArray(report.reformulation_proposals) ? report.reformulation_proposals : [];
    if (report.recommended_title || proposals.find((entry) => entry.type === 'title' || entry.original_title)) {
        const titleProposal = report.recommended_title || proposals.find((entry) => entry.type === 'title' || entry.original_title)?.proposal;
        if (titleProposal) {
            ensure(34);
            page.drawRectangle({ x: margin, y: y - 25, width, height: 25, color: navy });
            const titleLines = wrapped('TITRE RECOMMANDÉ : ' + titleProposal, bold, 8.5, width - 20);
            page.drawText(titleLines[0] || '', { x: margin + 10, y: y - 16, size: 8.5, font: bold, color: PDFLib.rgb(1, 1, 1) });
            y -= 34;
        }
    }
    proposals.forEach((entry) => {
        const original = entry.original || entry.intitule_original || '';
        const proposal = entry.proposal || entry.version_officier || '';
        const reason = entry.reason || entry.justification || '';
        if (original) paragraph('Formulation initiale : ' + original, { size: 7.8, color: muted });
        if (proposal) paragraph('Proposition à examiner : ' + proposal, { size: 8.5, bold: true, color: navy, indent: 8 });
        if (reason) paragraph('Intérêt : ' + reason, { size: 7.8, color: muted, indent: 8, after: 4 });
    });
    section('Accompagnement et références');
    paragraph('Actions prioritaires', { bold: true, color: navy, size: 9 });
    bulletList(report.priority_actions);
    paragraph('Références documentaires effectivement consultées', { bold: true, color: navy, size: 9, before: 5 });
    const references = report.references || report.reference_sources || [];
    bulletList(references.map((ref) => typeof ref === 'string' ? ref :
        [ref.category, ref.name, ref.year].filter(Boolean).join(' — ')));

    pages.forEach((currentPage, index) => {
        currentPage.drawLine({ start: { x: margin, y: 31 }, end: { x: margin + width, y: 31 }, thickness: 0.6, color: line });
        currentPage.drawText('DOCTRINE — Audit qualitatif CV ODS | Page ' + (index + 1) + ' / ' + pages.length, {
            x: margin, y: 19, size: 7, font: regular, color: muted
        });
    });
    return new Blob([await pdf.save({ useObjectStreams: false })], { type: 'application/pdf' });
}

export async function createCvAiReportPdf(report, options = {}) {
    const PDFLib = options.PDFLib || globalThis.PDFLib;
    if (!PDFLib?.PDFDocument || !PDFLib?.StandardFonts) {
        throw new Error('La bibliothèque PDF n’est pas chargée. Rechargez la page puis réessayez.');
    }

    if (report?.contest_type === 'ODS') return createOdsCvAuditPdf(report, PDFLib);

    const pdf = await PDFLib.PDFDocument.create();
    const regular = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    const bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    const pageSize = PDFLib.PageSizes.A4;
    const margin = 44;
    const bodySize = 9;
    const lineHeight = 13;
    const maxWidth = pageSize[0] - margin * 2;
    const blocks = [];
    const add = (text, style = {}) => blocks.push({ text: String(text ?? ''), ...style });
    const section = (title) => add(title, { bold: true, size: 12, before: 8, after: 3 });
    const list = (title, items) => {
        if (!Array.isArray(items) || !items.length) return;
        section(title);
        items.forEach((item) => add('- ' + item, { indent: 8 }));
    };
    const addChecks = (title, checks) => {
        if (!Array.isArray(checks) || !checks.length) return;
        section(title);
        checks.forEach((check) => {
            add(statusLabel(check.status) + ' - ' + check.item, { bold: true, before: 3 });
            add(check.observation, { indent: 10 });
        });
    };

    const contestType = report.contest_type === 'ODS' ? 'ODS' : 'BM4';
    add('RAPPORT DE CONTROLE DU CV - ' + contestType, { bold: true, size: 17, after: 6 });
    add('Candidat : ' + (report.candidateName || 'Non renseigné'), { bold: true, size: 11 });
    add('Date du contrôle : ' + new Date(report.generatedAt || Date.now()).toLocaleDateString('fr-FR'));
    add('Analyse assistée par IA - proposition indicative, à vérifier par l’Officier Guide et le candidat.', {
        before: 5,
        after: 4
    });
    if (report.overall_comment) add(report.overall_comment, { after: 3 });
    if (report.limitations) add('Limites de l’analyse : ' + report.limitations);

    addChecks('1. Contrôles formels', report.formal_checks);
    list('Points forts relevés', report.strengths);
    list('Points de vigilance', report.vigilance_points);
    addChecks('2. Vérifications de conformité méthodologique', (report.methodology_alignment || []).map((entry) => ({
        item: entry.requirement || 'Exigence méthodologique',
        status: entry.status === 'conforme' ? 'valide' : entry.status === 'partiel' ? 'a_ameliorer' : entry.status === 'a_travailler' ? 'critique' : 'non_verifiable',
        observation: [entry.observation, entry.evidence ? 'Élément relevé : ' + entry.evidence : ''].filter(Boolean).join(' — ')
    })));
    addChecks('3. Vérification des sources', (report.source_checks || []).map((entry) => ({
        item: entry.source || 'Source',
        status: entry.reliability === 'corrobore' ? 'valide' : entry.reliability === 'contradictoire' ? 'critique' : 'a_ameliorer',
        observation: entry.finding || ''
    })));
    if (Array.isArray(report.anonymity_alerts) && report.anonymity_alerts.length) {
        section('Alertes relatives à l’anonymat');
        report.anonymity_alerts.forEach((entry) => add(
            (entry.severity === 'critique' ? 'CRITIQUE' : 'À VÉRIFIER') + ' — ' +
            (entry.nature || 'Point à contrôler') + (entry.emplacement ? ' (' + entry.emplacement + ')' : ''),
            { before: 3 }
        ));
    }
    if (Array.isArray(report.six_pillars) && report.six_pillars.length) {
        section('Évaluation qualitative des six piliers ODS');
        report.six_pillars.forEach((entry) => {
            add((entry.pillar || 'Pilier') + ' — Niveau de preuve : ' + (entry.proof_level || 'non précisé'), { bold: true, before: 3 });
            add('Élément du CV : ' + (entry.evidence || 'Aucun élément explicite'), { indent: 10 });
            add('Recommandation : ' + (entry.recommendation || 'À préciser'), { indent: 10 });
        });
    }
    if (report.career_coherence) add('Cohérence du parcours : ' + report.career_coherence);
    if (report.visual_readability) add('Lisibilité visuelle : ' + report.visual_readability);
    addChecks('2. Impact visuel - lecture en trois secondes', report.visual_checks);
    if (Array.isArray(report.proof_levels) && report.proof_levels.length) {
        section(contestType === 'ODS' ? '3. Evaluation des six piliers ODS' : '3. Echelle de la preuve');
        report.proof_levels.forEach((entry) => {
            const level = Number(entry.level);
            const name = level === 1 ? 'Affirmer' : level === 2 ? 'Prouver' : 'Quantifier';
            add('Niveau ' + level + ' - ' + name + ' : ' + entry.claim, { bold: true, before: 3 });
            add('Elément du CV : ' + entry.evidence, { indent: 10 });
            add('Piste de correction : ' + entry.suggestion, { indent: 10 });
        });
    }
    list('4. Expériences à transformer', report.linear_experiences);
    list('5. Savoir-être et engagements', report.soft_skills);
    list('6. Actions prioritaires', report.priority_actions);
    list('Questions pour compléter les données', report.missing_data_questions);
    if (typeof report.proposed_cv_text === 'string' && report.proposed_cv_text.trim()) {
        section('7. Proposition de CV amélioré');
        report.proposed_cv_text.split(/\r?\n/).forEach(line => add(line.trim(), { indent: 8, after: 2 }));
    }

list('Questions pour compléter les données', report.missing_data_questions);

if (
    typeof report.proposed_cv_text === 'string' &&
    report.proposed_cv_text.trim()
) {
    section('7. Proposition de CV amélioré');

    report.proposed_cv_text.split(/\r?\n/).forEach((line) => {
        add(line.trim(), { indent: 8, after: 2 });
    });
}

    list('Rapports du jury transmis à Gemini', (report.reference_sources || []).map((reference) =>
        (reference.category ? reference.category + ' - ' : '') + reference.name));

    let page;
    let y;
    let pageNumber = 0;
    function newPage() {
        page = pdf.addPage(pageSize);
        pageNumber += 1;
        y = pageSize[1] - margin;
    }
    newPage();
    blocks.forEach((block) => {
        const size = block.size || bodySize;
        const font = block.bold ? bold : regular;
        const indent = block.indent || 0;
        const lines = wrapText(block.text, font, size, maxWidth - indent);
        if (block.before) y -= block.before;
        lines.forEach((line) => {
            if (y < margin + lineHeight) newPage();
            page.drawText(line, {
                x: margin + indent,
                y,
                size,
                font,
                color: block.bold ? PDFLib.rgb(0.12, 0.19, 0.15) : PDFLib.rgb(0.16, 0.18, 0.17)
            });
            y -= lineHeight;
        });
        if (block.after) y -= block.after;
    });
    pdf.getPages().forEach((currentPage, index) => {
        currentPage.drawText('DOCTRINE - Contrôle CV ' + contestType + ' | Page ' + (index + 1) + ' / ' + pageNumber, {
            x: margin,
            y: 22,
            size: 8,
            font: regular,
            color: PDFLib.rgb(0.35, 0.39, 0.36)
        });
    });
    return new Blob([await pdf.save({ useObjectStreams: false })], { type: 'application/pdf' });
}


/**
 * Produit un PDF autonome contenant uniquement la proposition de CV.
 * Le contenu est issu du brouillon IA de l'audit et doit être vérifié avant usage.
 */

async function createOdsStandardCvProposalPdf(report, PDFLib, draft) {
    const pdf = await PDFLib.PDFDocument.create();
    const regular = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    const bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    const pageSize = PDFLib.PageSizes.A4;
    const pageWidth = pageSize[0];
    const pageHeight = pageSize[1];
    const margin = 32;
    const maxWidth = pageWidth - margin * 2;
    const navy = PDFLib.rgb(0.075, 0.13, 0.22);
    const blue = PDFLib.rgb(0.16, 0.34, 0.49);
    const teal = PDFLib.rgb(0.13, 0.55, 0.57);
    const ink = PDFLib.rgb(0.15, 0.19, 0.23);
    const muted = PDFLib.rgb(0.39, 0.44, 0.49);
    const line = PDFLib.rgb(0.83, 0.87, 0.90);
    const pale = PDFLib.rgb(0.93, 0.96, 0.97);
    const white = PDFLib.rgb(1, 1, 1);
    const normalized = draft.replace(/\*\*/g, '').replace(/^\s*#{1,3}\s*/gm, '').replace(/\r/g, '').trim();
    const sourceLines = normalized.split('\n').map((value) => value.trim());
    const nonEmpty = sourceLines.filter(Boolean);
    const headerLines = nonEmpty.slice(0, 3);
    const lastHeader = headerLines[headerLines.length - 1] || '';
    const lastHeaderIndex = sourceLines.findIndex((value) => value === lastHeader);
    const bodyLines = sourceLines.slice(lastHeaderIndex + 1);
    const sectionPattern = /^(PROFIL|SYNTHÈSE|ACCROCHE|EXPÉRIENCES? PROFESSIONNELLES?|EXPÉRIENCES? OPÉRATIONNELLES?|COMPÉTENCES?(?: CLÉS)?|FORMATIONS?(?: MILITAIRES?)?(?: ET QUALIFICATIONS)?|DIPLÔMES?(?: ET QUALIFICATIONS)?|LANGUES?|POTENTIEL D['’]OFFICIER|SIX PILIERS|QUALITÉS?(?: PROFESSIONNELLES?)?|MAIS AUSSI(?:\.{0,3}|…)|ENGAGEMENTS?|CENTRES D['’]INTÉRÊT)$/i;
    const leftHeadings = /^(COMPÉTENCES?(?: CLÉS)?|FORMATIONS?(?: MILITAIRES?)?(?: ET QUALIFICATIONS)?|DIPLÔMES?(?: ET QUALIFICATIONS)?|LANGUES?|QUALITÉS?(?: PROFESSIONNELLES?)?|MAIS AUSSI(?:\.{0,3}|…)|ENGAGEMENTS?|CENTRES D['’]INTÉRÊT)$/i;
    const columns = { left: [], right: [] };
    let activeColumn = 'right';
    let currentSection = null;
    bodyLines.forEach((raw) => {
        const value = raw.replace(/\*\*/g, '').trim();
        if (!value) {
            if (currentSection) currentSection.items.push({ kind: 'gap' });
            return;
        }
        const clean = value.replace(/^[-•]\s*/, '');
        if (sectionPattern.test(clean)) {
            activeColumn = leftHeadings.test(clean) ? 'left' : 'right';
            currentSection = { kind: 'section', title: clean, items: [] };
            columns[activeColumn].push(currentSection);
            return;
        }
        if (!currentSection || columns[activeColumn].at(-1) !== currentSection) {
            currentSection = { kind: 'section', title: activeColumn === 'left' ? 'INFORMATIONS CLÉS' : 'PARCOURS PROFESSIONNEL', items: [] };
            columns[activeColumn].push(currentSection);
        }
        const isRole = /^(?:Depuis\s+\d{4}|\d{4}\s*[-–—]\s*\d{4}|\d{4}\s*[-–—]\s*(?:Aujourd'hui|aujourd'hui)|\d{4}\s*—)/i.test(clean);
        currentSection.items.push({ kind: /^[-•]\s*/.test(value) ? 'bullet' : isRole ? 'role' : 'body', text: clean });
    });
    const page = pdf.addPage(pageSize);
    const headerHeight = 106;
    page.drawRectangle({ x: 0, y: pageHeight - headerHeight, width: pageWidth, height: headerHeight, color: navy });
    page.drawRectangle({ x: margin, y: pageHeight - headerHeight + 13, width: 4, height: headerHeight - 26, color: teal });
    let headerY = pageHeight - 39;
    const headerName = headerLines[0] || 'Candidat ODS';
    wrapText(headerName, bold, 21, pageWidth - margin * 2 - 22).slice(0, 2).forEach((lineValue) => {
        page.drawText(lineValue, { x: margin + 15, y: headerY, size: 21, font: bold, color: white });
        headerY -= 24;
    });
    headerLines.slice(1).forEach((value) => {
        wrapText(value, regular, 8.5, pageWidth - margin * 2 - 22).slice(0, 2).forEach((lineValue) => {
            page.drawText(lineValue, { x: margin + 15, y: headerY, size: 8.5, font: regular, color: PDFLib.rgb(0.87, 0.92, 0.95) });
            headerY -= 12;
        });
    });
    const bodyTop = pageHeight - headerHeight - 19;
    const footerY = 19;
    const gutter = 15;
    const leftWidth = 158;
    const rightWidth = pageWidth - margin * 2 - leftWidth - gutter;
    const leftX = margin;
    const rightX = margin + leftWidth + gutter;
    const bottomY = 42;
    function layoutColumn(sections, width, size) {
        const rows = [];
        sections.forEach((section) => {
            rows.push({ kind: 'heading', text: section.title, height: 20 });
            section.items.forEach((item) => {
                if (item.kind === 'gap') { rows.push({ kind: 'gap', height: 3 }); return; }
                const font = item.kind === 'role' ? bold : regular;
                const currentSize = item.kind === 'role' ? size + 0.15 : size;
                const prefix = item.kind === 'bullet' ? '• ' : '';
                const lines = wrapText(prefix + item.text, font, currentSize, width - (item.kind === 'bullet' ? 5 : 0));
                rows.push({ kind: item.kind, lines, font, size: currentSize,
                    height: lines.length * (currentSize + 2.4) + (item.kind === 'role' ? 2 : 1) });
            });
            rows.push({ kind: 'gap', height: 5 });
        });
        return rows;
    }
    let chosenSize = 7.3;
    let leftRows;
    let rightRows;
    while (chosenSize >= 5.8) {
        leftRows = layoutColumn(columns.left, leftWidth, chosenSize);
        rightRows = layoutColumn(columns.right, rightWidth, chosenSize);
        const leftHeight = leftRows.reduce((sum, row) => sum + row.height, 0);
        const rightHeight = rightRows.reduce((sum, row) => sum + row.height, 0);
        if (Math.max(leftHeight, rightHeight) <= bodyTop - bottomY) break;
        chosenSize -= 0.2;
    }
    const leftHeight = leftRows.reduce((sum, row) => sum + row.height, 0);
    const rightHeight = rightRows.reduce((sum, row) => sum + row.height, 0);
    if (Math.max(leftHeight, rightHeight) > bodyTop - bottomY) {
        throw new Error('Le CV ODS est trop dense pour tenir sur une page A4. Le Prompt 3 doit le synthétiser sans supprimer de faits utiles.');
    }
    page.drawRectangle({ x: leftX, y: bottomY, width: leftWidth, height: bodyTop - bottomY, color: pale });
    page.drawRectangle({ x: leftX, y: bottomY, width: 3, height: bodyTop - bottomY, color: teal });
    page.drawLine({ start: { x: rightX - 8, y: bottomY }, end: { x: rightX - 8, y: bodyTop }, thickness: 0.6, color: PDFLib.rgb(0.85, 0.89, 0.92) });
    function drawColumn(rows, x, width) {
        let y = bodyTop - 8;
        rows.forEach((row) => {
            if (row.kind === 'gap') { y -= row.height; return; }
            if (row.kind === 'heading') {
                page.drawText(row.text.toUpperCase(), { x: x + 7, y: y - 1, size: 8.2, font: bold, color: blue });
                page.drawRectangle({ x: x + 7, y: y - 5, width: Math.min(width - 14, 28), height: 2, color: teal });
                y -= row.height;
                return;
            }
            row.lines.forEach((lineValue) => {
                page.drawText(lineValue, { x: x + 7, y, size: row.size, font: row.font,
                    color: row.kind === 'role' ? blue : ink });
                y -= row.size + 2.4;
            });
            y -= row.kind === 'role' ? 2 : 1;
        });
    }
    drawColumn(leftRows, leftX, leftWidth);
    drawColumn(rightRows, rightX, rightWidth);
    page.drawLine({ start: { x: margin, y: 31 }, end: { x: pageWidth - margin, y: 31 }, thickness: 0.6, color: PDFLib.rgb(0.83, 0.87, 0.90) });
    page.drawText('DOCTRINE  ·  CV ODS  ·  Proposition de travail — validation humaine obligatoire', {
        x: margin, y: footerY, size: 6.2, font: regular, color: muted
    });

    const questions = Array.isArray(report?.missing_data_questions)
        ? report.missing_data_questions.filter((question) => typeof question === 'string' && question.trim())
        : [];
    if (questions.length !== 3) throw new Error('La feuille de préparation ODS doit contenir exactement trois questions.');
    const oralPitfalls = Array.isArray(report?.oral_pitfalls)
        ? report.oral_pitfalls.filter((entry) => typeof entry === 'string' && entry.trim())
        : [];
    if (!oralPitfalls.length) throw new Error('Les points de vigilance pour la préparation orale sont absents.');
    const annex = pdf.addPage(pageSize);
    annex.drawRectangle({ x: 0, y: pageHeight - 72, width: pageWidth, height: 72, color: navy });
    annex.drawText('PRÉPARATION À L’ENTRETIEN ODS', {
        x: margin, y: pageHeight - 34, size: 15, font: bold, color: PDFLib.rgb(1, 1, 1)
    });
    annex.drawText('Document distinct du CV · Support candidat / Officier Guide', {
        x: margin, y: pageHeight - 51, size: 7.5, font: regular, color: PDFLib.rgb(0.91, 0.94, 0.97)
    });
    let annexY = pageHeight - 96;
    const annexWidth = maxWidth - 12;
    let annexSize = 8.1;
    function annexLayout(size) {
        const rows = [];
        const addHeading = (label) => rows.push({ heading: label, height: 18 });
        const addText = (value, index) => {
            const wrapped = wrapText((index === null ? '' : (index + '. ')) + String(value).slice(0, 650), regular, size, annexWidth - 8);
            rows.push({ lines: wrapped, height: wrapped.length * (size + 3) + 5 });
        };
        addHeading('A. POINTS DE VIGILANCE POUR L’ENTRETIEN');
        oralPitfalls.forEach((entry, index) => addText(entry, index + 1));
        addHeading('B. QUESTIONS CIBLÉES À TRAVAILLER');
        questions.forEach((entry, index) => addText(entry, index + 1));
        return rows;
    }
    let rows;
    let annexHeight;
    while (annexSize >= 6) {
        rows = annexLayout(annexSize);
        annexHeight = rows.reduce((sum, row) => sum + row.height, 0);
        if (annexHeight <= annexY - 48) break;
        annexSize -= 0.25;
    }
    if (annexHeight > annexY - 48) throw new Error('La feuille de préparation orale ODS dépasse une page A4. Réduisez les points de vigilance sans supprimer les trois questions.');
    rows.forEach((row) => {
        if (row.heading) {
            annex.drawRectangle({ x: margin, y: annexY - 3, width: maxWidth, height: 14, color: pale });
            annex.drawText(row.heading, { x: margin + 6, y: annexY, size: 9, font: bold, color: navy });
            annexY -= row.height;
        } else {
            row.lines.forEach((lineValue) => {
                annex.drawText(lineValue, { x: margin + 8, y: annexY, size: annexSize, font: regular, color: ink });
                annexY -= annexSize + 3;
            });
            annexY -= 5;
        }
    });
    annex.drawLine({ start: { x: margin, y: 34 }, end: { x: pageWidth - margin, y: 34 }, thickness: 0.6, color: line });
    annex.drawText('DOCTRINE · Préparation orale ODS · Validation humaine obligatoire', {
        x: margin, y: footerY, size: 6.5, font: regular, color: muted
    });
    return new Blob([await pdf.save({ useObjectStreams: false })], { type: 'application/pdf' });
}

export async function createCvProposalPdf(report, options = {}) {
    const PDFLib = options.PDFLib || globalThis.PDFLib;
    if (!PDFLib?.PDFDocument || !PDFLib?.StandardFonts) {
        throw new Error('La bibliothèque PDF n’est pas chargée. Rechargez la page puis réessayez.');
    }
    const contestType = String(report?.contest_type || 'BM4').toUpperCase() === 'ODS' ? 'ODS' : 'BM4';
    const draft = String(report?.proposed_cv_text || '').replace(/\\n/g, '\n').trim();
    if (!report?.readable || !draft) throw new Error('Aucune proposition de CV exploitable n’est disponible.');
    const phoneMatch = contestType === 'ODS'
        ? draft.match(/(?:téléphone|tél\.?|portable|mobile)\s*[:\-]?\s*([+0-9\s().-]{8,})/i)
        : null;
    if (phoneMatch && phoneMatch[1].replace(/\D/g, '').length !== 10) {
        throw new Error('Le numéro de téléphone du CV ODS doit comporter exactement dix chiffres.');
    }
    if (contestType === 'ODS' && (
        /\b(?:né\s*e?\s*le|date de naissance|situation familiale|adresse personnelle)\b/i.test(draft) ||
        /[A-Z0-9._%+-]+@(gmail\.com|yahoo\.[A-Z.]+|hotmail\.com|outlook\.com|live\.com|icloud\.com|orange\.fr|laposte\.(?:net|fr)|free\.fr)/i.test(draft) ||
        /\b\d{1,4}\s+(?:rue|avenue|boulevard|impasse|allée|chemin)\b/i.test(draft)
    )) {
        throw new Error('La proposition contient une donnée personnelle non autorisée (adresse personnelle, état civil ou courriel non professionnel). Le PDF ODS n’a pas été généré.');
    }
    if (contestType === 'ODS') return createOdsStandardCvProposalPdf(report, PDFLib, draft);
    const pdf = await PDFLib.PDFDocument.create();
    const regular = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    const bold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    const pageSize = PDFLib.PageSizes.A4;
    const margin = 38;
    const titleSize = 13;
    const lineHeight = 11;
    const maxWidth = pageSize[0] - margin * 2;
    const lines = [];
    const normalized = draft
        .replace(/\*\*/g, '')
        .replace(/[\t ]+$/gm, '')
        .replace(/\r/g, '');
    normalized.split('\n').forEach((raw) => {
        const text = raw.trim();
        if (!text) { lines.push({ text: '', heading: false }); return; }
        const heading = /^(#{1,3}\s|[A-ZÀ-Ü][A-ZÀ-Ü0-9 &'’.-]{2,}$|Mais aussi\.\.\.$)/.test(text);
        const clean = text.replace(/^#{1,3}\s*/, '').replace(/^[-•]\s*/, '• ');
        wrapText(clean, heading ? bold : regular, 8.3, maxWidth).forEach((line) => lines.push({ text: line, heading }));
    });
    let fontSize = 8.3;
    let usedHeight = lines.reduce((height, line) => height + (line.heading ? 12 : line.text ? lineHeight : 5), 0);
    const availableHeight = pageSize[1] - margin * 2 - 46;
    while (usedHeight > availableHeight && fontSize > 6.2) {
        fontSize -= 0.3;
        usedHeight = lines.reduce((height, line) => height + (line.heading ? fontSize + 4 : line.text ? fontSize + 2.2 : 4), 0);
    }
    if (usedHeight > availableHeight) {
        throw new Error('La proposition dépasse une page A4 même après ajustement. Le CV doit être davantage synthétisé.');
    }
    const page = pdf.addPage(pageSize);
    page.drawText('PROPOSITION DE CV — CONCOURS ' + contestType, {
        x: margin, y: pageSize[1] - margin - titleSize, size: titleSize, font: bold,
        color: PDFLib.rgb(0.10, 0.16, 0.14)
    });
    page.drawText('Brouillon généré par IA — à vérifier et valider avec le candidat', {
        x: margin, y: pageSize[1] - margin - 30, size: 7.5, font: regular,
        color: PDFLib.rgb(0.38, 0.40, 0.39)
    });
    let y = pageSize[1] - margin - 48;
    lines.forEach((line) => {
        if (!line.text) { y -= 4; return; }
        const size = line.heading ? fontSize + 0.7 : fontSize;
        page.drawText(line.text, {
            x: margin, y, size, font: line.heading ? bold : regular,
            color: PDFLib.rgb(0.12, 0.15, 0.14)
        });
        y -= line.heading ? size + 4 : size + 2.2;
    });
    page.drawText('DOCTRINE — Proposition non officielle — validation humaine obligatoire', {
        x: margin, y: 20, size: 7, font: regular, color: PDFLib.rgb(0.40, 0.42, 0.41)
    });
    const questions = Array.isArray(report?.missing_data_questions)
        ? report.missing_data_questions.filter((question) => typeof question === 'string' && question.trim()).slice(0, 3)
        : [];
    if (contestType === 'ODS') {
        if (questions.length !== 3) throw new Error('La feuille de préparation ODS doit contenir exactement trois questions.');
        const oralPitfalls = Array.isArray(report?.oral_pitfalls)
            ? report.oral_pitfalls.filter((entry) => typeof entry === 'string' && entry.trim()).slice(0, 6)
            : [];
        if (!oralPitfalls.length) throw new Error('Les points de vigilance pour la préparation orale sont absents.');
        const annex = pdf.addPage(pageSize);
        const ink = PDFLib.rgb(0.12, 0.15, 0.14);
        const muted = PDFLib.rgb(0.38, 0.40, 0.39);
        const navy = PDFLib.rgb(0.10, 0.16, 0.14);
        annex.drawText('PRÉPARATION À L’ENTRETIEN — CONCOURS ODS', {
            x: margin, y: pageSize[1] - margin - titleSize, size: titleSize, font: bold, color: navy
        });
        annex.drawText('Document distinct du CV — support d’accompagnement candidat / Officier Guide', {
            x: margin, y: pageSize[1] - margin - 30, size: 7.5, font: regular, color: muted
        });
        let annexY = pageSize[1] - margin - 58;
        const drawSectionTitle = (label) => {
            annex.drawText(label, { x: margin, y: annexY, size: 10, font: bold, color: navy });
            annexY -= 17;
        };
        const drawItem = (label, index, size = 8.2) => {
            const wrapped = wrapText((index + 1) + '. ' + String(label).slice(0, 420), regular, size, maxWidth - 8);
            wrapped.forEach((line) => {
                annex.drawText(line, { x: margin + 6, y: annexY, size, font: regular, color: ink });
                annexY -= size + 3;
            });
            annexY -= 5;
        };
        drawSectionTitle('A. POINTS DE VIGILANCE POUR L’ENTRETIEN');
        oralPitfalls.forEach((entry, index) => drawItem(entry, index));
        annexY -= 4;
        drawSectionTitle('B. QUESTIONS À POSER AU CANDIDAT');
        questions.forEach((entry, index) => drawItem(entry, index, 8.5));
        if (annexY < 48) throw new Error('La feuille de préparation orale dépasse une page A4. Réduisez le nombre ou la longueur des points de vigilance.');
        annex.drawLine({ start: { x: margin, y: 31 }, end: { x: pageSize[0] - margin, y: 31 }, thickness: 0.6, color: PDFLib.rgb(0.87, 0.89, 0.91) });
        annex.drawText('DOCTRINE — Préparation orale ODS — validation humaine obligatoire', {
            x: margin, y: 20, size: 7, font: regular, color: muted
        });
    } else if (questions.length) {
        const questionsPage = pdf.addPage(pageSize);
        questionsPage.drawText('INFORMATIONS RESTANT À COMPLÉTER — CONCOURS ' + contestType, {
            x: margin, y: pageSize[1] - margin - titleSize, size: titleSize, font: bold,
            color: PDFLib.rgb(0.10, 0.16, 0.14)
        });
        questionsPage.drawText('Éléments à confirmer avec le candidat — aucune donnée ne doit être inventée', {
            x: margin, y: pageSize[1] - margin - 30, size: 7.5, font: regular,
            color: PDFLib.rgb(0.38, 0.40, 0.39)
        });
        let questionY = pageSize[1] - margin - 58;
        questions.forEach((question, index) => {
            const wrapped = wrapText((index + 1) + '. ' + question, regular, 10, maxWidth);
            wrapped.forEach((line) => {
                questionsPage.drawText(line, {
                    x: margin, y: questionY, size: 10, font: regular,
                    color: PDFLib.rgb(0.12, 0.15, 0.14)
                });
                questionY -= 15;
            });
            questionY -= 10;
        });
        questionsPage.drawText('DOCTRINE — Informations à compléter — validation humaine obligatoire', {
            x: margin, y: 20, size: 7, font: regular, color: PDFLib.rgb(0.40, 0.42, 0.41)
        });
    }
    return new Blob([await pdf.save({ useObjectStreams: false })], { type: 'application/pdf' });
}

