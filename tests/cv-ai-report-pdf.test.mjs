import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import * as PDFLib from 'pdf-lib';
import { createCvAiReportPdf } from '../app/cv-ai-report-pdf.mjs';

test('génère un rapport CV BM4 PDF paginé avec les constats et la proposition', async () => {
    const report = {
        candidateName: 'Candidat BM4',
        generatedAt: '2026-12-06T08:00:00.000Z',
        readable: true,
        overall_comment: 'Rapport indicatif à vérifier avec le candidat.',
        limitations: 'Le nombre exact de polices n’est pas vérifiable.',
        formal_checks: [{
            item: 'Orthographe et syntaxe',
            status: 'a_ameliorer',
            observation: 'Présence de quelques fautes : accord à corriger.'
        }],
        visual_checks: [{
            item: 'Guidage du regard par mots-clés en gras sans titres en gras',
            status: 'a_ameliorer',
            observation: 'Les titres soulignés sont à harmoniser.'
        }],
        proof_levels: [{
            claim: 'Encadrement d’une équipe',
            level: 2,
            evidence: 'Responsabilité décrite sans effectif.',
            suggestion: 'Ajouter l’effectif réel.'
        }],
        linear_experiences: ['Transformer la liste des postes en compétences ciblées.'],
        soft_skills: ['Préciser le niveau d’engagement associatif.'],
        priority_actions: ['Ajouter les chiffres vérifiés.'],
        proposed_cv_text: Array.from({ length: 180 }, (_, index) =>
            'Expérience professionnelle ' + (index + 1) + ' — conduite et coordination de missions BM4.').join('\n'),
        missing_data_questions: ['Quel effectif ?', 'Quel volume ?', 'Quel budget ?'],
        reference_sources: [{ category: 'Rapport officiel du jury BM4', name: 'Rapport 2025.pdf' }]
    };

    const blob = await createCvAiReportPdf(report, { PDFLib });
    assert.equal(blob.type, 'application/pdf');
    const pdf = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    assert.ok(pdf.getPageCount() > 1, 'les rapports longs doivent être répartis sur plusieurs pages');
});

test('le rapport reste exportable si le CV est illisible', async () => {
    const blob = await createCvAiReportPdf({
        candidateName: 'Candidat BM4',
        readable: false,
        limitations: 'Le PDF fourni est illisible.',
        formal_checks: [],
        visual_checks: [],
        proof_levels: [],
        linear_experiences: [],
        soft_skills: [],
        priority_actions: [],
        proposed_cv_text: '',
        missing_data_questions: [],
        reference_sources: [],
        overall_comment: 'Aucune réécriture n’a été générée.'
    }, { PDFLib });

    assert.equal(blob.type, 'application/pdf');
    assert.ok(blob.size > 0);
});


test('génère un CV BM4 sur une page et un CV ODS accompagné de sa feuille orale distincte', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    const proposed_cv_text = 'TITRE DU CONCOURS\\n\\nAccroche professionnelle.\\n\\nEXPÉRIENCES\\nConduite de missions et **coordination** de [À CONFIRMER PAR LE CANDIDAT].\\n\\nMais aussi...\\nEngagement associatif.';
    const bm4 = await createCvProposalPdf({ contest_type: 'BM4', readable: true, proposed_cv_text }, { PDFLib });
    const bm4Pdf = await PDFDocument.load(new Uint8Array(await bm4.arrayBuffer()));
    assert.equal(bm4Pdf.getPageCount(), 1);
    const ods = await createCvProposalPdf({
        contest_type: 'ODS',
        readable: true,
        proposed_cv_text,
        oral_pitfalls: ['Préciser le rôle personnel exercé dans la conduite du projet et les résultats effectivement obtenus.'],
        missing_data_questions: [
            'Quel effectif avez-vous réellement encadré ?',
            'Quelles décisions avez-vous personnellement prises ?',
            'Quel résultat vérifiable pouvez-vous confirmer ?'
        ]
    }, { PDFLib });
    const odsPdf = await PDFDocument.load(new Uint8Array(await ods.arrayBuffer()));
    assert.equal(odsPdf.getPageCount(), 2);
});

test('refuse une proposition ODS qui réintroduit des données personnelles explicites', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    await assert.rejects(() => createCvProposalPdf({
        contest_type: 'ODS',
        readable: true,
        proposed_cv_text: 'CV ODS\\nAdresse personnelle : 12 rue exemple'
    }, { PDFLib }), /donnée personnelle/);
});


test('ajoute les informations restant à compléter dans une annexe distincte du CV', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    const blob = await createCvProposalPdf({
        contest_type: 'BM4',
        readable: true,
        proposed_cv_text: 'BREVET MILITAIRE DE 4E NIVEAU\\n\\nEXPÉRIENCES\\nConduite de missions.',
        missing_data_questions: [
            'Quel effectif avez-vous encadré ?',
            'Quel volume d’activité avez-vous suivi ?',
            'Quel résultat mesurable avez-vous obtenu ?'
        ]
    }, { PDFLib });
    const pdf = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    assert.equal(pdf.getPageCount(), 2);
});

test('autorise identité, téléphone valide et courriel professionnel dans le CV ODS sans photographie', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    const blob = await createCvProposalPdf({
        contest_type: 'ODS',
        readable: true,
        proposed_cv_text: 'Jean DUPONT\\nTéléphone : 0612345678\\nCourriel : jean.dupont@intradef.gouv.fr\\nCandidat au concours ODS.',
        oral_pitfalls: ['Préparer un exemple concret de commandement et de coordination.'],
        missing_data_questions: ['Question 1 ?', 'Question 2 ?', 'Question 3 ?']
    }, { PDFLib });
    const pdf = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    assert.equal(pdf.getPageCount(), 2);
});

test('refuse un numéro de téléphone ODS qui ne comporte pas dix chiffres', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    await assert.rejects(() => createCvProposalPdf({
        contest_type: 'ODS',
        readable: true,
        proposed_cv_text: 'CV ODS\\nTéléphone : 061234567',
        oral_pitfalls: ['Préparer un exemple concret.'],
        missing_data_questions: ['Question 1 ?', 'Question 2 ?', 'Question 3 ?']
    }, { PDFLib }), /exactement dix chiffres/);
});

test('refuse une adresse personnelle, un état civil ou un courriel non professionnel dans le CV ODS', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    for (const proposed_cv_text of [
        'CV ODS\\ncontact@gmail.com',
        'CV ODS\\nAdresse personnelle : 12 rue des Lilas',
        'CV ODS\\nDate de naissance : 12/03/1980'
    ]) {
        await assert.rejects(() => createCvProposalPdf({
            contest_type: 'ODS',
            readable: true,
            proposed_cv_text,
            oral_pitfalls: ['Préparer un exemple concret.'],
            missing_data_questions: ['Question 1 ?', 'Question 2 ?', 'Question 3 ?']
        }, { PDFLib }), /donnée personnelle/);
    }
});

test('exige les points de vigilance et exactement trois questions sur la feuille distincte ODS', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    await assert.rejects(() => createCvProposalPdf({
        contest_type: 'ODS',
        readable: true,
        proposed_cv_text: 'CV ODS\\nExpériences.',
        oral_pitfalls: [],
        missing_data_questions: ['Question 1 ?', 'Question 2 ?', 'Question 3 ?']
    }, { PDFLib }), /points de vigilance/);
    await assert.rejects(() => createCvProposalPdf({
        contest_type: 'ODS',
        readable: true,
        proposed_cv_text: 'CV ODS\\nExpériences.',
        oral_pitfalls: ['Préparer un exemple.'],
        missing_data_questions: ['Question unique ?']
    }, { PDFLib }), /exactement trois questions/);
});

test('génère un rapport qualitatif ODS sans note ni statut de décision', async () => {
    const report = {
        contest_type: 'ODS',
        generated_at: '2026-12-13T08:00:00.000Z',
        overall_diagnostic: 'Le CV présente un parcours cohérent et des responsabilités à mieux expliciter.',
        limitations: 'La mise en page du document source n’était pas entièrement exploitable.',
        strengths: ['Expérience de coordination décrite.'],
        vigilance_points: ['Les résultats concrets restent insuffisamment documentés.'],
        methodology_alignment: [
            { requirement: 'Lecture en 40 secondes', observation: 'Le titre est explicite.', evidence: 'Titre en tête du CV.' },
            { requirement: 'Fil conducteur', observation: 'Le lien entre deux expériences reste à clarifier.', evidence: 'Deux postes successifs.' }
        ],
        six_pillars: [{ pillar: 'Accomplissements', evidence: 'Conduite d’une activité.', proof_level: 'partiel', recommendation: 'Préciser le résultat réel.' }],
        career_coherence: 'La progression des responsabilités mérite d’être explicitée.',
        visual_readability: 'La hiérarchie des rubriques est lisible.',
        oral_pitfalls: ['Pouvoir préciser les résultats réellement obtenus.'],
        reformulation_proposals: [{ original: 'Participation à un projet.', proposal: 'Contribution à la coordination du projet.', reason: 'Précise le rôle sans inventer de résultat.' }],
        questions_to_candidate: ['Quel résultat concret pouvez-vous confirmer ?'],
        priority_actions: ['Préciser les résultats vérifiables.']
    };
    const blob = await createCvAiReportPdf(report, { PDFLib });
    assert.equal(blob.type, 'application/pdf');
    const pdf = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    assert.ok(pdf.getPageCount() >= 1);
    assert.ok(blob.size > 0);
});



test('le modèle HTML de référence ODS expose les rubriques qualitatives sans note ni verdict', async () => {
    const { readFile } = await import('node:fs/promises');
    const template = await readFile(new URL('../app/templates/template_rapport_ods.html', import.meta.url), 'utf8');
    assert.match(template, /Audit qualitatif de candidature/);
    assert.match(template, /Points forts à capitaliser/);
    assert.match(template, /Points de vigilance/);
    assert.match(template, /Diagnostic détaillé par axe/);
    assert.match(template, /Analyse qualitative des six piliers/);
    assert.match(template, /Questions à poser au candidat/);
    assert.match(template, /Références documentaires effectivement consultées/);
    assert.doesNotMatch(template, /Note Jury|note_globale|éliminatoire|Président du Jury/i);
});


test('tous les CV ODS utilisent le gabarit graphique commun A4 et une feuille orale distincte', async () => {
    const { createCvProposalPdf } = await import('../app/cv-ai-report-pdf.mjs');
    const blob = await createCvProposalPdf({
        contest_type: 'ODS',
        readable: true,
        proposed_cv_text: [
            'Camille MARTIN',
            'Candidat ODS · Spécialité Restauration',
            'Grade et affectation confirmés',
            'PROFIL',
            'Parcours professionnel dans le soutien et le management.',
            'EXPÉRIENCES PROFESSIONNELLES',
            'Depuis 2022 — Responsable de structure',
            'Pilotage des activités et coordination des équipes.',
            'COMPÉTENCES CLÉS',
            'Management, organisation et suivi de la performance.',
            'FORMATIONS MILITAIRES',
            'Qualification professionnelle documentée.',
            'MAIS AUSSI…',
            'Engagement complémentaire vérifié.'
        ].join('\\n'),
        oral_pitfalls: ['Préciser le périmètre de responsabilité et les résultats effectivement obtenus.'],
        missing_data_questions: ['Quel effectif ?', 'Quel budget ?', 'Quel résultat vérifiable ?']
    }, { PDFLib });
    const pdf = await PDFDocument.load(new Uint8Array(await blob.arrayBuffer()));
    assert.equal(pdf.getPageCount(), 2);
    for (const page of pdf.getPages()) {
        assert.equal(Math.round(page.getWidth()), Math.round(PDFLib.PageSizes.A4[0]));
        assert.equal(Math.round(page.getHeight()), Math.round(PDFLib.PageSizes.A4[1]));
    }
});
