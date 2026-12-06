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

export async function createCvAiReportPdf(report, options = {}) {
    const PDFLib = options.PDFLib || globalThis.PDFLib;
    if (!PDFLib?.PDFDocument || !PDFLib?.StandardFonts) {
        throw new Error('La bibliothèque PDF n’est pas chargée. Rechargez la page puis réessayez.');
    }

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
    if (report.readable && report.proposed_cv_text) {
        section('7. Proposition de CV à vérifier et mettre en page');
        String(report.proposed_cv_text).split(/\r?\n/).forEach((line) => add(line));
    }
    list('Questions pour compléter les données', report.missing_data_questions);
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
