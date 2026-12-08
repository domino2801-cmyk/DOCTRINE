(function () {
    'use strict';

    if (new URLSearchParams(window.location.search).get('embedded') === '1') {
        document.body.classList.add('is-embedded');
    }

    const GUIDE_ROLES = new Set(['guide', 'officier_guide']);
    const STALE_AFTER_DAYS = 14;
    const REVIEW_RUBRICS = {
        proposition: {
            label: 'Fiche de proposition',
            coefficient: 5,
            weight: 71.43,
            formLabel: 'Forme, présentation, cadrage, expression écrite & posture',
            contentLabel: 'Introduction, problématique, solutions, avis et conclusion',
            criteria: [
                { key: 'form', label: '1. Forme, présentation, cadrage, expression écrite & posture', max: 6, group: 'form' },
                { key: 'introduction', label: '2. Introduction en entonnoir', max: 3, group: 'content' },
                { key: 'problematique_donnees', label: '3. Problématique, faits & critères de décision', max: 3, group: 'content' },
                { key: 'solutions', label: '4. Solutions réalisables', max: 4, group: 'content' },
                { key: 'avis_conclusion', label: '5. Avis du rédacteur, conclusion & suites à donner', max: 4, group: 'content' }
            ]
        },
        support_oral: {
            label: 'Fiche support oral',
            coefficient: 2,
            weight: 28.57,
            formLabel: 'Format opératoire, structuration, clarté, transitions & langue',
            contentLabel: 'Introduction, plaidoyer et conclusion',
            criteria: [
                { key: 'operatoire_forme', label: '1. Format opératoire, structuration, clarté, transitions & langue', max: 6, group: 'form' },
                { key: 'oral_introduction', label: '2. Introduction en cinq temps — tension', max: 4, group: 'content' },
                { key: 'oral_argumentaire', label: '3. Plaidoyer & argumentation ID1/ID2/ID3', max: 7, group: 'content' },
                { key: 'oral_conclusion', label: '4. Conclusion & ouverture', max: 3, group: 'content' }
            ]
        }
    };
    const JURY_CHECKLISTS = {
        proposition: [
            { key: 'p_form_pages', label: 'Gabarit EM : timbre, destinataire réel (décideur), objet précis, références et pièces jointes.' },
            { key: 'p_form_header', label: 'Lisibilité : copie propre et aérée, titres soulignés et sauts de ligne.' },
            { key: 'p_form_references', label: 'Style impersonnel : aucun « je / nous / on » (expression au nom du bureau).' },
            { key: 'p_form_style', label: 'Langue et plagiat : phrases courtes (sujet-verbe-complément), orthographe soignée et aucune recopie mot pour mot du dossier.' },
            { key: 'p_intro_context', label: 'Préambule : fait générateur posé clairement, sans banalités.' },
            { key: 'p_intro_solution', label: 'Idée maîtresse : réponse engagée et justifiée (car / parce que), distincte de la simple description technique.' },
            { key: 'p_intro_plan', label: 'Annonce du plan : personnalisée et adaptée au sujet (pas de formule bateau).' },
            { key: 'p_problem_facts', label: 'Situation actuelle : synthèse factuelle, chiffrée et réglementaire (issue uniquement du dossier).' },
            { key: 'p_problem_level', label: 'Problématique : question centrale posée explicitement au bon niveau de commandement.' },
            { key: 'p_problem_criteria', label: 'Critères de choix : impératifs identifiés (délais, coût, légalité, efficacité, etc.).' },
            { key: 'p_solutions_three', label: 'Pertinence : trois solutions réalisables (ou deux solides), réalistes, légales et bien différenciées.' },
            { key: 'p_solutions_details', label: 'Caractérisation : chaque solution explique concrètement les moyens, coûts et délais.' },
            { key: 'p_solutions_risks', label: 'Triptyque rédigé : avantages, inconvénients et risques rédigés en phrases complètes.' },
            { key: 'p_opinion', label: 'Démonstration : choix justifié en croisant les solutions avec les critères de la partie 1, sans nouvel argument.' },
            { key: 'p_risk_mitigation', label: 'Maîtrise des risques : inconvénients relativisés et mesures concrètes pour limiter les risques.' },
            { key: 'p_conclusion', label: 'Conclusion et suites : idée maîtresse reformulée et actions immédiates pour initier la décision.' }
        ],
        support_oral: [
            { key: 'oral_operatoire', label: '1. Format opératoire : support visuel immédiatement exploitable, structuré et non résumé de la fiche écrite.' },
            { key: 'oral_introduction', label: '2. Introduction en cinq temps : accroche contradictoire, question-problème, limites, IM et plan.' },
            { key: 'oral_argumentaire', label: '3. Plaidoyer ID1 / ID2 / ID3 étayé par des faits, chiffres et preuves du dossier.' },
            { key: 'oral_conclusion', label: '4. Conclusion : synthèse des parties, rappel de l’IM, ouverture et suites immédiates.' },
            { key: 'oral_clarte', label: '5. Transitions logiques explicites et enchaînement cohérent des idées.' },
            { key: 'oral_transitions', label: 'Sigles développés et vocabulaire militaire précis.' },
            { key: 'oral_langue', label: 'Orthographe, langue et lisibilité matérielle maîtrisées.' }
        ]
    };
    const JURY_CHECKLIST_SCORE_MAP = {
        proposition: {
            form: ['p_form_pages', 'p_form_header', 'p_form_references'],
            expression_ecrite_posture: ['p_form_style', 'p_form_references'],
            introduction: ['p_intro_context', 'p_intro_solution', 'p_intro_plan'],
            problematique_criteres: ['p_problem_facts', 'p_problem_level', 'p_problem_criteria'],
            solutions: ['p_solutions_three', 'p_solutions_details', 'p_solutions_risks'],
            avis_redacteur: ['p_opinion', 'p_risk_mitigation'],
            conclusion_suites: ['p_conclusion']
        },
        support_oral: {
            operatoire_forme: ['oral_operatoire'],
            oral_introduction: ['oral_introduction'],
            oral_argumentaire: ['oral_argumentaire'],
            oral_conclusion: ['oral_conclusion'],
            oral_clarte_transitions_langue: ['oral_clarte', 'oral_transitions', 'oral_langue']
        }
    };
    const auth = window.DoctrineAuth;
    const nav = document.getElementById('guideModule8Nav');
    const app = document.getElementById('guideModule8App');
    const accessState = document.getElementById('guideAccessState');

    let candidates = [];
    let selectedCandidateId = '';
    let requestGeneration = 0;
    let aiCorrectionGeneration = 0;
    let reviewContextGeneration = 0;
    let reviewEditGeneration = 0;
    let activeReviewCandidate = null;
    let activeReviewSubmission = null;
    let savedReviewReport = null;
    let isAuthorized = false;
    let isAdminUser = false;
    let pageBindingsAttached = false;

    function rubricFor(submission) {
        return REVIEW_RUBRICS[submission?.submission_type] || REVIEW_RUBRICS.proposition;
    }

    function savedReviewFor(submission, overrideSubmission, overrideReview) {
        return overrideSubmission && submission?.id === overrideSubmission.id
            ? overrideReview
            : (submission?.reviews || [])[0];
    }

    function reviewGrade(review) {
        if (!review || review.grade === null || review.grade === undefined || review.grade === '') return null;
        const grade = Number(review.grade);
        return Number.isFinite(grade) && grade >= 0 && grade <= 20
            ? Math.round(grade * 100) / 100
            : null;
    }

    function weightedSynthesisGrade(submissions, dossier, overrideSubmission, overrideReview) {
        const dossierSubmissions = submissions.filter(function (submission) {
            return String(submission.dossier) === String(dossier);
        });
        const proposition = dossierSubmissions.find(function (submission) {
            return submission.submission_type !== 'support_oral';
        });
        const oralSupport = dossierSubmissions.find(function (submission) {
            return submission.submission_type === 'support_oral';
        });
        const propositionGrade = reviewGrade(savedReviewFor(proposition, overrideSubmission, overrideReview));
        const oralGrade = reviewGrade(savedReviewFor(oralSupport, overrideSubmission, overrideReview));
        if (propositionGrade === null || oralGrade === null) return null;
        return Math.round(((propositionGrade * 5 + oralGrade * 2) / 7) * 100) / 100;
    }

    function decodeClaims(token) {
        try {
            const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
            return JSON.parse(decodeURIComponent(escape(atob(payload))));
        } catch (error) {
            console.warn('Lecture des droits DOCTRINE impossible.', error);
            return null;
        }
    }

    async function currentAccess() {
        if (!auth || typeof auth.jeton !== 'function') return null;
        const token = await auth.jeton();
        if (!token) return null;
        const claims = decodeClaims(token);
        if (!claims) return null;
        const metadata = claims.app_metadata || {};
        const role = String(metadata.role || '').trim().toLowerCase();
        const specialty = String(metadata.specialty || '').trim().toUpperCase();
        const admin = role === 'admin' || metadata.bm4_admin === true ||
            metadata.bm4_admin === 'true' || metadata.bm4_admin === 1 || metadata.bm4_admin === '1';
        return {
            token: token,
            userId: claims.sub || '',
            allowed: admin || (GUIDE_ROLES.has(role) && specialty === 'OG'),
            isAdmin: admin,
            profile: metadata
        };
    }

    function updateNavigation(allowed) {
        if (!nav) return;
        nav.hidden = !allowed;
        if (!app) {
            document.dispatchEvent(new CustomEvent('doctrine:guide-access-change', {
                detail: { allowed: allowed }
            }));
        }
    }

    function setStatus(element, message, kind) {
        if (!element) return;
        element.textContent = message || '';
        element.classList.toggle('is-error', kind === 'error');
        element.classList.toggle('is-success', kind === 'success');
    }

    function apiUrl(path) {
        return auth.url.replace(/\/$/, '') + path;
    }

    async function api(path, options) {
        const token = await auth.jeton();
        if (!token) throw new Error('Session expirée. Connectez-vous à nouveau.');
        options = options || {};
        const headers = {
            apikey: auth.key,
            Authorization: 'Bearer ' + token
        };
        if (options.body !== undefined) headers['Content-Type'] = 'application/json';
        if (options.prefer) headers.Prefer = options.prefer;
        const response = await fetch(apiUrl(path), {
            method: options.method || 'GET',
            headers: headers,
            body: options.body === undefined ? undefined : JSON.stringify(options.body)
        });
        const payload = await response.json().catch(function () { return {}; });
        if (!response.ok) {
            const detail = payload.message || payload.msg || payload.error_description || payload.error;
            const error = new Error(detail || 'Requête DOCTRINE refusée (HTTP ' + response.status + ').');
            error.status = response.status;
            throw error;
        }
        return payload;
    }

    function formatDate(value) {
        if (!value) return 'Non renseignée';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return 'Non renseignée';
        return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    }

    function relativeDate(value) {
        if (!value) return 'Aucune activité enregistrée';
        const timestamp = new Date(value).getTime();
        if (!Number.isFinite(timestamp)) return 'Date inconnue';
        const days = Math.round((timestamp - Date.now()) / 86400000);
        const relative = new Intl.RelativeTimeFormat('fr-FR', { numeric: 'auto' });
        if (Math.abs(days) >= 1) return relative.format(days, 'day');
        const hours = Math.round((timestamp - Date.now()) / 3600000);
        if (Math.abs(hours) >= 1) return relative.format(hours, 'hour');
        const minutes = Math.round((timestamp - Date.now()) / 60000);
        return relative.format(minutes, 'minute');
    }

    function selectedPeriodResults(candidate) {
        const results = candidate.qcm && Array.isArray(candidate.qcm.results) ? candidate.qcm.results : [];
        const days = Number(document.getElementById('guidePeriodFilter')?.value || 30);
        const cutoff = days > 0 ? Date.now() - days * 86400000 : 0;
        return results.filter(function (result) {
            if (result.score === null || result.score === undefined || result.score === '') return false;
            const score = Number(result.score);
            const timestamp = Date.parse(result.created_at || '');
            return Number.isFinite(score) && (!cutoff || (Number.isFinite(timestamp) && timestamp >= cutoff));
        });
    }

    function average(results) {
        const scores = results.filter(function (result) {
            return result.score !== null && result.score !== undefined && result.score !== '';
        }).map(function (result) { return Number(result.score); }).filter(Number.isFinite);
        return scores.length ? scores.reduce(function (sum, score) { return sum + score; }, 0) / scores.length : null;
    }

    function proposalSubmissions(candidate) {
        const submissions = candidate.doctrine && Array.isArray(candidate.doctrine.submissions)
            ? candidate.doctrine.submissions : [];
        return submissions.filter(function (submission) {
            return submission.submission_type !== 'support_oral';
        });
    }

    function validDossierCount(candidate) {
        const valid = new Set();
        proposalSubmissions(candidate).forEach(function (submission) {
            const review = (submission.reviews || [])[0];
            if (review && review.status === 'valide') valid.add(String(submission.dossier));
        });
        return valid.size;
    }

    function reworkCount(candidate) {
        return new Set(proposalSubmissions(candidate).filter(function (submission) {
            const review = (submission.reviews || [])[0];
            return review && review.status === 'a_reprendre';
        }).map(function (submission) { return String(submission.dossier); })).size;
    }

    function candidateStatus(candidate) {
        const score = average(selectedPeriodResults(candidate));
        const lastActivity = Date.parse(candidate.doctrine?.last_activity || '');
        const inactive = !Number.isFinite(lastActivity) ||
            Date.now() - lastActivity > STALE_AFTER_DAYS * 86400000;
        if (score === null || score < 10 || inactive) {
            return { label: 'EN DIFFICULTÉ', className: 'guide-status-risk', score: score };
        }
        if (score > 14) return { label: 'PRÊT', className: 'guide-status-ready', score: score };
        return { label: 'À SURVEILLER', className: 'guide-status-watch', score: score };
    }

    function shouldShowRelaunch(candidate) {
        const lastActivity = Date.parse(candidate.doctrine?.last_activity || '');
        return !Number.isFinite(lastActivity) || Date.now() - lastActivity > 7 * 86400000;
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function candidateName(candidate) {
        return [candidate.grade, candidate.name].filter(Boolean).join(' ') || candidate.email || 'Candidat';
    }

    function candidatePseudonym(candidate) {
        return String(candidate?.pseudonym || candidate?.pseudo || candidate?.Pseudo || '').trim();
    }

    const AI_REVIEW_MARKER = 'ÉVALUATION IA — SYNTHÈSE';

    function hasSavedAiEvaluation(review) {
        return Boolean(review && String(review.comment || '').includes(AI_REVIEW_MARKER) &&
            reviewGrade(review) !== null);
    }

    async function enrichCandidatePseudonyms() {
        const ids = candidates.map(function (item) { return item.candidate?.id; }).filter(Boolean);
        if (!ids.length) return;
        try {
            const profiles = await api('/rest/v1/profiles?select=id,pseudo,Pseudo&id=in.(' +
                ids.map(encodeURIComponent).join(',') + ')');
            const byId = new Map((Array.isArray(profiles) ? profiles : []).map(function (profile) {
                return [String(profile.id), String(profile.pseudo || profile.Pseudo || '').trim()];
            }));
            candidates.forEach(function (item) {
                item.candidate.pseudonym = byId.get(String(item.candidate.id)) || '';
            });
        } catch (error) {
            // Le nom d'identité n'est jamais substitué au pseudonyme dans le PDF.
            console.warn('Lecture des pseudonymes candidats indisponible ; export PDF suspendu si pseudonyme absent.', error);
            candidates.forEach(function (item) { item.candidate.pseudonym = ''; });
        }
    }

    function candidateMeta(candidate) {
        return [
            candidate.voie ? candidate.concours + ' ' + candidate.voie : candidate.concours,
            candidate.specialty,
            candidate.unit,
            candidate.email
        ].filter(Boolean).join(' · ');
    }

    function candidateContestBadge(candidate) {
        const contest = ['BM4', 'ODS', 'EMIA'].includes(candidate.concours) ? candidate.concours : 'BM4';
        const badge = element('span', 'guide-contest-badge guide-contest-' + contest.toLowerCase(), contest);
        if (candidate.voie) badge.textContent += ' · ' + candidate.voie;
        return badge;
    }

    function addCandidateCell(parent, candidate) {
        parent.appendChild(candidateContestBadge(candidate));
        parent.appendChild(element('span', 'guide-person-name', candidateName(candidate)));
        parent.appendChild(element('span', 'guide-person-meta', candidateMeta(candidate) || 'Profil incomplet'));
    }

    function createActions(candidate) {
        const actions = element('div', 'guide-row-actions');
        const open = element('button', 'guide-button', 'Voir le dossier');
        open.type = 'button';
        open.addEventListener('click', function () { selectCandidate(candidate.candidate.id); });
        actions.appendChild(open);

        const email = candidate.candidate.email;
        const reminder = email && shouldShowRelaunch(candidate) ? element('a', 'guide-button', 'Relancer') : null;
        if (reminder) {
            const contestLabel = candidate.candidate.concours || 'BM4';
            reminder.href = 'mailto:' + encodeURIComponent(email) +
                '?subject=' + encodeURIComponent('Suivi de votre préparation ' + contestLabel) +
                '&body=' + encodeURIComponent('Bonjour,\n\nJe vous contacte au sujet de votre préparation ' + contestLabel + '.\n\nCordialement,');
            reminder.setAttribute('aria-label', 'Relancer ' + candidateName(candidate));
            actions.appendChild(reminder);
        }
        return actions;
    }

    function renderCandidateRow(candidate) {
        const status = candidateStatus(candidate);
        const row = document.createElement('tr');
        const identity = document.createElement('td');
        addCandidateCell(identity, candidate.candidate);
        const qcm = document.createElement('td');
        if ((candidate.candidate.concours || 'BM4') === 'BM4') {
            qcm.appendChild(element('span', 'guide-status-badge ' + status.className, status.label));
            qcm.appendChild(element('span', 'guide-score-line',
                (status.score === null ? 'Aucune moyenne' : status.score.toFixed(2) + ' / 20') +
                ' · Palier ' + String(candidate.qcm?.progress?.max_unlocked_questions || 10) + ' Q'));
        } else {
            qcm.appendChild(element('span', 'guide-score-line', 'QCM BM4 : sans objet'));
        }
        const productions = document.createElement('td');
        if ((candidate.candidate.concours || 'BM4') === 'BM4') {
            productions.appendChild(element('span', '', Math.min(8, validDossierCount(candidate)) + ' / 8 fiches validées'));
            productions.appendChild(element('span', 'guide-production-line', reworkCount(candidate) + ' fiche(s) à corriger'));
        } else {
            const documents = candidate.doctrine?.multi_submissions || [];
            productions.appendChild(element('span', '', documents.length + ' dépôt(s)'));
            productions.appendChild(element('span', 'guide-production-line',
                documents.filter(function (document) { return document.statut === 'en_attente'; }).length + ' en attente'));
        }
        const activity = document.createElement('td');
        activity.appendChild(element('span', 'guide-activity-line', relativeDate(candidate.doctrine?.last_activity)));
        const actionCell = document.createElement('td');
        actionCell.appendChild(createActions(candidate));
        row.append(identity, qcm, productions, activity, actionCell);
        return row;
    }

    function renderCandidateCard(candidate) {
        const status = candidateStatus(candidate);
        const card = element('article', 'guide-cohort-card');
        const identity = element('div');
        addCandidateCell(identity, candidate.candidate);
        card.appendChild(identity);
        const score = element('div');
        if ((candidate.candidate.concours || 'BM4') === 'BM4') {
            score.appendChild(element('span', 'guide-status-badge ' + status.className, status.label));
            score.appendChild(element('span', 'guide-score-line',
                (status.score === null ? 'Aucune moyenne' : status.score.toFixed(2) + ' / 20') +
                ' · Palier ' + String(candidate.qcm?.progress?.max_unlocked_questions || 10) + ' Q'));
        } else {
            score.appendChild(element('span', 'guide-score-line', 'Cohorte ' + candidateContestBadge(candidate.candidate).textContent));
        }
        card.appendChild(score);
        card.appendChild(element('div', 'guide-production-line',
            (candidate.candidate.concours || 'BM4') === 'BM4'
                ? Math.min(8, validDossierCount(candidate)) + ' / 8 fiches validées · ' + reworkCount(candidate) + ' à corriger'
                : (candidate.doctrine?.multi_submissions || []).length + ' dépôt(s) de document'));
        card.appendChild(element('div', 'guide-activity-line',
            'Dernière activité : ' + relativeDate(candidate.doctrine?.last_activity)));
        card.appendChild(createActions(candidate));
        return card;
    }

    function filteredCandidates() {
        const selected = document.getElementById('guideCandidateFilter')?.value || '';
        return selected ? candidates.filter(function (candidate) {
            return candidate.candidate.id === selected;
        }) : candidates;
    }

    function renderCohort() {
        const rows = document.getElementById('guideCohortRows');
        const cards = document.getElementById('guideCohortCards');
        const empty = document.getElementById('guideEmptyCohort');
        if (!rows || !cards) return;
        rows.replaceChildren();
        cards.replaceChildren();
        const visible = filteredCandidates();
        visible.forEach(function (candidate) {
            rows.appendChild(renderCandidateRow(candidate));
            cards.appendChild(renderCandidateCard(candidate));
        });
        if (empty) empty.hidden = candidates.length > 0;
        const count = document.getElementById('guideCohortCount');
        if (count) count.textContent = candidates.length + (candidates.length > 1 ? ' candidats' : ' candidat');

        const allOption = document.getElementById('guideCandidateFilter')?.options[0];
        if (allOption) allOption.textContent = 'Tous mes candidats (' + candidates.length + ')';
        const detailSelect = document.getElementById('guideDetailCandidate');
        if (detailSelect) {
            const selected = selectedCandidateId;
            detailSelect.replaceChildren(new Option('— Choisir un candidat —', ''));
            candidates.forEach(function (candidate) {
                detailSelect.add(new Option(candidateName(candidate.candidate), candidate.candidate.id));
            });
            detailSelect.value = selected;
        }
        renderDetails();
    }

    function selectCandidate(candidateId) {
        selectedCandidateId = candidateId;
        const detailSelect = document.getElementById('guideDetailCandidate');
        const filter = document.getElementById('guideCandidateFilter');
        if (detailSelect) detailSelect.value = candidateId;
        if (filter) filter.value = '';
        renderCohort();
        document.getElementById('guideCandidateDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function renderProgress(candidate) {
        const container = document.getElementById('guideProgressModules');
        if (!container) return;
        container.replaceChildren();
        const doctrine = candidate.doctrine || {};
        const events = doctrine.progress_events || [];
        const submissions = doctrine.submissions || [];
        const documents = new Set((doctrine.documents || []).map(function (doc) {
            return doc.document_title;
        }).filter(Boolean)).size;
        const proposalCount = submissions.filter(function (item) { return item.submission_type !== 'support_oral'; }).length;
        const oralCount = submissions.filter(function (item) { return item.submission_type === 'support_oral'; }).length;
        const dossierCount = new Set(submissions.map(function (item) { return String(item.dossier); })).size;
        const corrections = new Set(events.filter(function (event) {
            return event.module_id === '4' && event.event_type === 'correction_accessible';
        }).map(function (event) { return String(event.dossier); })).size;
        const scores = (candidate.qcm?.results || []).map(function (result) {
            return Number(result.score);
        }).filter(Number.isFinite);
        const average = scores.length ? scores.reduce(function (sum, score) { return sum + score; }, 0) / scores.length : null;

        function eventFor(id) {
            return events.find(function (event) {
                return String(event.module_id) === String(id) && event.event_type === 'module_completed';
            }) || null;
        }
        function card(name, done, started, detail, date) {
            const item = element('article', 'guide-progress-card');
            item.classList.toggle('is-complete', Boolean(done));
            item.append(element('span', '', name));
            item.append(element('strong', '', done
                ? 'Validé' + (date ? ' · ' + formatDate(date) : '')
                : (started ? 'En cours' : 'Non commencé')));
            if (detail) item.append(element('small', 'guide-progress-detail', detail));
            container.appendChild(item);
        }

        const module1 = eventFor(1);
        const module2 = eventFor(2);
        const module3 = eventFor(3);
        const module4 = eventFor(4);
        const module5 = eventFor(5);
        const module6 = eventFor(6);
        const module7 = eventFor(7);
        const cv = doctrine.candidate_cv;
        const retex = doctrine.retex;
        function started(id) {
            return events.some(function (event) {
                return String(event.module_id) === String(id) && event.event_type === 'module_started';
            });
        }
        card('Module 1', Boolean(module1), started(1), 'Présentation lue et validation enregistrée', module1?.created_at);
        card('Module 2', Boolean(module2), started(2) || documents > 0, documents + ' document(s) consulté(s)', module2?.created_at);
        card('Module 3', Boolean(module3), started(3), 'Validation à la première ouverture', module3?.created_at);
        card('Module 4', Boolean(module4) || dossierCount >= 2, started(4) || dossierCount > 0,
            dossierCount + ' dossier(s) avec fiche(s) transmise(s) · ' + corrections + ' corrigé(s) accessible(s)', module4?.created_at);
        card('Module 5', Boolean(module5) || (average !== null && average >= 13), started(5) || scores.length > 0,
            average === null ? 'Aucun résultat QCM enregistré' : 'Moyenne QCM-MAJOR : ' + average.toFixed(2) + ' / 20',
            module5?.created_at);
        card('Module 6', Boolean(cv) || Boolean(module6), Boolean(cv) || started(6),
            cv ? 'CV transmis le ' + formatDate(cv.uploaded_at) : 'CV en attente',
            module6?.created_at || cv?.uploaded_at);
        card('Module 7', Boolean(retex) || Boolean(module7), Boolean(retex) || started(7),
            retex ? 'RETEX transmis le ' + formatDate(retex.created_at) : 'RETEX en attente',
            module7?.created_at || retex?.created_at);
        [
            ['Fiches de proposition', proposalCount + ' dépôt(s)'],
            ['Supports oraux', oralCount + ' dépôt(s)']
        ].forEach(function (entry) {
            const item = element('article', 'guide-progress-card');
            item.append(element('span', '', entry[0]), element('strong', '', entry[1]));
            container.appendChild(item);
        });
    }

    function renderSubmissions(candidate) {
        const container = document.getElementById('guideSubmissions');
        const count = document.getElementById('guideProductionCount');
        const alert = document.getElementById('guideReviewAlert');
        if (!container) return;
        container.replaceChildren();
        const submissions = candidate.doctrine?.submissions || [];
        const oralSupportCount = submissions.filter(function (submission) {
            return submission.submission_type === 'support_oral';
        }).length;
        if (count) count.textContent = Math.min(8, validDossierCount(candidate)) +
            ' / 8 propositions validées · ' + oralSupportCount + ' support(s) oral(aux) transmis';
        const needsWork = reworkCount(candidate);
        if (alert) {
            alert.hidden = needsWork === 0;
            alert.textContent = needsWork + ' fiche(s) à corriger.';
        }
        if (!submissions.length) {
            container.appendChild(element('p', 'guide-muted', 'Aucune fiche transmise.'));
            return;
        }
        submissions.forEach(function (submission) {
            const card = element('article', 'guide-submission-card');
            const description = element('div');
            const isOralSupport = submission.submission_type === 'support_oral';
            description.appendChild(element('strong', '', (isOralSupport ? 'Fiche support oral' : 'Fiche de proposition') +
                ' — Dossier ' + submission.dossier));
            const review = (submission.reviews || [])[0];
            const decision = review
                ? (review.status === 'valide' ? 'Validé' : review.status === 'a_reprendre' ? 'À reprendre' : 'En attente')
                    + (review.grade === null || review.grade === undefined ? '' : ' · ' + Number(review.grade).toFixed(2) + ' / 20')
                : 'En attente d’évaluation';
            description.appendChild(element('span', 'guide-review-label',
                formatDate(submission.created_at) + ' · ' + decision));
            if (!isOralSupport) {
                const weightedGrade = weightedSynthesisGrade(submissions, submission.dossier);
                const oralSubmission = submissions.find(function (candidateSubmission) {
                    return String(candidateSubmission.dossier) === String(submission.dossier)
                        && candidateSubmission.submission_type === 'support_oral';
                });
                const oralReview = (oralSubmission?.reviews || [])[0];
                const hasComponentGrade = reviewGrade(review) !== null || reviewGrade(oralReview) !== null;
                if (weightedGrade !== null || hasComponentGrade) {
                    description.appendChild(element('span', 'guide-review-label', weightedGrade === null
                        ? reviewGrade(review) === null
                            ? 'Synthèse pondérée par coefficients 5 et 2 : note de la fiche de proposition manquante.'
                            : 'Synthèse pondérée 70/30 : note du support oral manquante.'
                        : 'Synthèse pondérée 70/30 : ' +
                            weightedGrade.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) +
                            ' / 20'));
                }
            }
            card.appendChild(description);
            const button = element('button', 'guide-button guide-button-primary',
                isOralSupport ? 'Ouvrir le support oral' : 'Ouvrir la fiche de proposition');
            button.type = 'button';
            button.disabled = !submission.storage_path;
            if (!submission.storage_path) button.title = 'Cette fiche a été transmise avant l’archivage des PDF.';
            button.addEventListener('click', function () { openSubmission(candidate, submission); });
            const actions = element('div', 'guide-row-actions');
            actions.appendChild(button);
            const aiAlreadySaved = hasSavedAiEvaluation(review);
            const aiButton = element('button', 'guide-button',
                aiAlreadySaved ? 'ÉVALUATION IA — EFFECTUÉE' : 'ÉVALUATION IA');
            aiButton.type = 'button';
            aiButton.disabled = !submission.storage_path || aiAlreadySaved;
            aiButton.classList.toggle('guide-ai-completed', aiAlreadySaved);
            aiButton.title = aiAlreadySaved
                ? 'Évaluation IA générée et enregistrée. Elle ne peut pas être relancée pour cette fiche.'
                : 'Produire une analyse détaillée et indicative ; la validation finale appartient à l’Officier Guide.';
            aiButton.addEventListener('click', function () {
                runAiCorrection(candidate, submission, aiButton);
            });
            actions.appendChild(aiButton);
            card.appendChild(actions);
            container.appendChild(card);
        });
    }

    function renderThemeHistory(candidate) {
        const container = document.getElementById('guideThemeHistory');
        const strengths = document.getElementById('guideStrengths');
        if (!container || !strengths) return;
        container.replaceChildren();
        strengths.replaceChildren();
        const results = selectedPeriodResults(candidate);
        const byTheme = new Map();
        results.forEach(function (result) {
            const score = Number(result.score);
            if (!Number.isFinite(score)) return;
            const theme = String(result.theme || 'Thème non renseigné');
            if (!byTheme.has(theme)) byTheme.set(theme, []);
            byTheme.get(theme).push(score);
        });
        const themes = Array.from(byTheme.entries()).map(function (entry) {
            return {
                name: entry[0],
                average: entry[1].reduce(function (sum, value) { return sum + value; }, 0) / entry[1].length,
                count: entry[1].length
            };
        }).sort(function (a, b) { return b.average - a.average; });
        if (!themes.length) {
            container.appendChild(element('p', 'guide-muted', 'Aucun résultat QCM pour la période sélectionnée.'));
            strengths.appendChild(element('span', 'guide-muted', 'Aucun point fort ou axe d’effort disponible.'));
            return;
        }
        themes.forEach(function (theme) {
            const row = element('div', 'guide-theme-row');
            row.appendChild(element('span', '', theme.name + ' · ' + theme.count + ' série(s)'));
            const track = element('div', 'guide-theme-track');
            const fill = element('div', 'guide-theme-fill');
            fill.style.width = Math.max(0, Math.min(100, theme.average * 5)) + '%';
            track.appendChild(fill);
            row.appendChild(track);
            row.appendChild(element('span', 'guide-theme-score', theme.average.toFixed(2) + ' / 20'));
            container.appendChild(row);
        });
        const best = themes.slice(0, 2);
        const effort = themes.slice(-2).reverse();
        best.forEach(function (theme) {
            strengths.appendChild(element('span', 'guide-theme-chip', 'Point fort · ' + theme.name + ' (' + theme.average.toFixed(1) + ')'));
        });
        effort.forEach(function (theme) {
            if (best.some(function (item) { return item.name === theme.name; })) return;
            strengths.appendChild(element('span', 'guide-theme-chip', 'À travailler · ' + theme.name + ' (' + theme.average.toFixed(1) + ')'));
        });
    }

    function renderAdmission(candidate) {
        const data = candidate.admission || {};
        const setValue = function (id, value) {
            const input = document.getElementById(id);
            if (input) input.value = value === null || value === undefined ? '' : value;
        };
        setValue('guideCcpmDate', data.ccpm_date);
        setValue('guideCcpmScore', data.ccpm_score);
        setValue('guideOralsDone', data.mock_orals_done ?? 0);
        setValue('guideOralsTarget', data.mock_orals_target ?? 4);
        setValue('guideNotes', data.guide_notes || '');
        const validated = document.getElementById('guideCcpmValidated');
        if (validated) validated.checked = Boolean(data.ccpm_validated);
        const nextOral = document.getElementById('guideNextOral');
        if (nextOral) {
            const date = data.next_oral_date ? new Date(data.next_oral_date) : null;
            nextOral.value = date && !Number.isNaN(date.getTime())
                ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
                : '';
        }
    }

    function renderDetails() {
        const panel = document.getElementById('guideCandidateDetail');
        const candidate = candidates.find(function (item) {
            return item.candidate.id === selectedCandidateId;
        });
        if (!panel) return;
        panel.hidden = !candidate;
        if (!candidate) return;
        const isBm4 = (candidate.candidate.concours || 'BM4') === 'BM4';
        const qcmSummary = document.getElementById('guideQcmSummary');
        const qcmTab = document.getElementById('guideTabQcm');
        const qcmPanel = document.getElementById('guidePanelQcm');
        const cvSection = document.getElementById('guideCandidateCvSection');
        const bm4SubmissionSection = document.getElementById('guideBm4SubmissionsSection');
        const multiContestSection = document.getElementById('guideMultiContestSection');
        if (qcmSummary) qcmSummary.hidden = !isBm4;
        if (qcmTab) qcmTab.hidden = !isBm4;
        if (qcmPanel) qcmPanel.hidden = !isBm4;
        if (cvSection) cvSection.hidden = !isBm4;
        if (bm4SubmissionSection) bm4SubmissionSection.hidden = !isBm4;
        if (multiContestSection) multiContestSection.hidden = isBm4;
        if (!isBm4) {
            activateTab('complete');
            if (qcmPanel) qcmPanel.hidden = true;
        }
        const title = document.getElementById('guideDetailTitle');
        const subtitle = document.getElementById('guideDetailSubtitle');
        if (title) title.textContent = candidateName(candidate.candidate);
        if (subtitle) subtitle.textContent = candidateMeta(candidate.candidate);

        const results = candidate.qcm?.results || [];
        const currentAverage = average(selectedPeriodResults(candidate));
        const mean = document.getElementById('guideAverage');
        if (mean) mean.textContent = currentAverage === null ? '—' : currentAverage.toFixed(2) + ' / 20';
        const now = Date.now();
        const current30 = average(results.filter(function (result) {
            const timestamp = Date.parse(result.created_at || '');
            return Number.isFinite(timestamp) && now - timestamp <= 30 * 86400000;
        }));
        const previous30 = average(results.filter(function (result) {
            const timestamp = Date.parse(result.created_at || '');
            return Number.isFinite(timestamp) && now - timestamp > 30 * 86400000 &&
                now - timestamp <= 60 * 86400000;
        }));
        const trend = document.getElementById('guideTrend');
        if (trend) trend.textContent = current30 === null || previous30 === null
            ? 'Données insuffisantes'
            : (current30 - previous30 >= 0 ? '+' : '') + (current30 - previous30).toFixed(2) + ' pt';
        const maxLevel = document.getElementById('guideMaxLevel');
        if (maxLevel) maxLevel.textContent = (candidate.qcm?.progress?.max_unlocked_questions || 10) + ' Q';
        if (isBm4) renderThemeHistory(candidate);
        renderProgress(candidate);
        if (isBm4) {
            renderCandidateCv(candidate);
            renderSubmissions(candidate);
        }
        renderMultiContestSubmissions(candidate);
        renderAdmission(candidate);
    }

    async function renderCandidateCv(candidate) {
        const status = document.getElementById('guideCandidateCvStatus');
        const actions = document.getElementById('guideCandidateCvActions');
        if (!status || !actions) return;
        actions.replaceChildren();
        status.textContent = 'Vérification du dépôt du CV…';
        try {
            const cv = candidate.doctrine?.candidate_cv;
            if (!cv) {
                status.textContent = 'Aucun CV déposé pour ce candidat. Le module 6 reste en attente de son CV.';
                return;
            }
            status.textContent = 'CV reçu : ' + cv.original_filename + ' — déposé le ' +
                formatDate(cv.uploaded_at) + ' — ' + Math.ceil(Number(cv.file_size || 0) / 1024) + ' Ko.';
            const metadataRows = await api('/rest/v1/doctrine_candidate_cvs?select=storage_path&candidate_id=eq.' +
                encodeURIComponent(candidate.candidate.id) + '&limit=1');
            if (!metadataRows.length) throw new Error('Métadonnées du CV indisponibles.');
            cv.storage_path = metadataRows[0].storage_path;
            const button = element('button', 'guide-button guide-button-primary', 'Consulter le CV (PDF)');
            button.type = 'button';
            button.addEventListener('click', async function () {
                button.disabled = true;
                try {
                    const path = cv.storage_path.split('/').map(encodeURIComponent).join('/');
                    const signed = await api('/storage/v1/object/sign/doctrine-candidate-cv/' + path, {
                        method: 'POST',
                        body: { expiresIn: 300 }
                    });
                    const signedUrl = signed.signedURL || signed.signedUrl;
                    if (!signedUrl) throw new Error('Lien sécurisé du CV indisponible.');
                    const tab = window.open('about:blank', '_blank');
                    if (!tab) throw new Error('Autorisez les fenêtres contextuelles pour consulter le CV.');
                    tab.opener = null;
                    tab.location.href = relativeStorageUrl(signedUrl);
                } catch (error) {
                    setStatus(status, error.message || 'Ouverture du CV impossible.', 'error');
                } finally {
                    button.disabled = false;
                }
            });
            actions.appendChild(button);
        } catch (error) {
            setStatus(status, error.message || 'Vérification du CV impossible.', 'error');
        }
    }

    function renderMultiContestSubmissions(candidate) {
        const container = document.getElementById('guideMultiContestSubmissions');
        const count = document.getElementById('guideMultiContestCount');
        const empty = document.getElementById('guideMultiContestEmpty');
        if (!container) return;
        container.replaceChildren();
        const submissions = candidate.doctrine?.multi_submissions || [];
        if (count) count.textContent = submissions.length + (submissions.length === 1 ? ' document' : ' documents');
        if (empty) empty.hidden = submissions.length > 0;
        const labels = {
            synthese: 'Note de synthèse',
            question_associee: 'Question associée',
            raep: 'Dossier RAEP',
            cv: 'CV',
            lettre_motivation: 'Lettre de motivation',
            dissertation: 'Dissertation / production écrite',
            oral_support: 'Support oral'
        };
        submissions.forEach(function (submission) {
            const card = element('article', 'guide-multi-submission');
            const summary = element('div');
            summary.appendChild(element('h4', '', labels[submission.type_document] || submission.type_document));
            const details = [
                candidate.candidate.concours || 'Concours non renseigné',
                candidate.candidate.voie || '',
                submission.specialite || candidate.candidate.specialty || '',
                submission.dossier_ref || '',
                formatDate(submission.created_at),
                submission.statut === 'corrige' ? 'Corrigé' : 'En attente'
            ].filter(Boolean).join(' · ');
            summary.appendChild(element('div', 'guide-multi-submission-meta', details));
            card.appendChild(summary);

            const download = element('button', 'guide-button guide-button-primary', 'Consulter le dépôt');
            download.type = 'button';
            download.addEventListener('click', async function () {
                download.disabled = true;
                let tab = null;
                try {
                    tab = window.open('about:blank', '_blank');
                    if (!tab) throw new Error('Autorisez les fenêtres contextuelles pour consulter le document.');
                    tab.opener = null;
                    const path = submission.file_path.split('/').map(encodeURIComponent).join('/');
                    const signed = await api('/storage/v1/object/sign/anc-submissions/' + path, {
                        method: 'POST',
                        body: { expiresIn: 300 }
                    });
                    const signedUrl = signed.signedURL || signed.signedUrl;
                    if (!signedUrl) throw new Error('Lien temporaire de consultation indisponible.');
                    tab.location.href = relativeStorageUrl(signedUrl);
                } catch (error) {
                    if (tab && !tab.closed) tab.close();
                    setStatus(document.getElementById('guideStatus'),
                        error.message || 'Ouverture du dépôt impossible.', 'error');
                } finally {
                    download.disabled = false;
                }
            });
            card.appendChild(download);

            const review = document.createElement('form');
            const gradeLabel = element('label', '', 'Note simulée /20');
            const grade = document.createElement('input');
            grade.type = 'number';
            grade.min = '0';
            grade.max = '20';
            grade.step = '0.01';
            grade.value = submission.note_simulee === null ? '' : String(submission.note_simulee);
            gradeLabel.appendChild(grade);
            const commentLabel = element('label', '', 'Commentaire Officier Guide');
            const comment = document.createElement('textarea');
            comment.rows = 3;
            comment.maxLength = 4000;
            comment.value = submission.commentaire_og || '';
            commentLabel.appendChild(comment);
            const save = element('button', 'guide-button guide-button-primary', 'Enregistrer la correction');
            save.type = 'submit';
            const feedback = element('p', 'guide-form-status');
            feedback.setAttribute('role', 'status');
            review.append(gradeLabel, commentLabel, save, feedback);
            review.addEventListener('submit', async function (event) {
                event.preventDefault();
                if (!grade.value && !comment.value.trim()) {
                    setStatus(feedback, 'Saisissez une note ou un commentaire avant d’enregistrer.', 'error');
                    return;
                }
                save.disabled = true;
                setStatus(feedback, 'Enregistrement en cours…');
                try {
                    const score = grade.value === '' ? null : Number(grade.value);
                    if (score !== null && (!Number.isFinite(score) || score < 0 || score > 20)) {
                        throw new Error('La note doit être comprise entre 0 et 20.');
                    }
                    await api('/rest/v1/doctrine_submissions?id=eq.' + encodeURIComponent(submission.id), {
                        method: 'PATCH',
                        body: {
                            statut: 'corrige',
                            note_simulee: score,
                            commentaire_og: comment.value.trim() || null,
                            updated_at: new Date().toISOString()
                        }
                    });
                    submission.statut = 'corrige';
                    submission.note_simulee = score;
                    submission.commentaire_og = comment.value.trim() || null;
                    setStatus(feedback, 'Correction enregistrée et visible par le candidat.', 'success');
                } catch (error) {
                    setStatus(feedback, error.message || 'Enregistrement de la correction impossible.', 'error');
                } finally {
                    save.disabled = false;
                }
            });
            card.appendChild(review);
            container.appendChild(card);
        });
    }

    async function enrichCandidateProgress(candidate) {
        const candidateId = encodeURIComponent(candidate.candidate.id);
        const contest = encodeURIComponent(candidate.candidate.concours || 'BM4');
        const doctrine = candidate.doctrine || (candidate.doctrine = {});
        const requests = await Promise.allSettled([
            api('/rest/v1/doctrine_progress_events?select=event_type,module_id,dossier,created_at&user_id=eq.' +
                candidateId + '&concours=eq.' + contest + '&order=created_at.desc'),
            api('/rest/v1/doctrine_retex?select=created_at&user_id=eq.' + candidateId + '&limit=1'),
            api('/rest/v1/doctrine_candidate_cvs?select=uploaded_at,original_filename,file_size&candidate_id=eq.' +
                candidateId + '&limit=1')
        ]);
        if (requests[0].status === 'fulfilled') doctrine.progress_events = requests[0].value || [];
        if (requests[1].status === 'fulfilled') doctrine.retex = requests[1].value?.[0] || null;
        if (requests[2].status === 'fulfilled') doctrine.candidate_cv = requests[2].value?.[0] || null;
        doctrine.progress_sync_error = requests.some(function (request) { return request.status === 'rejected'; });
        return candidate;
    }

    async function loadDashboard() {
        const status = document.getElementById('guideStatus');
        const generation = ++requestGeneration;
        setStatus(status, 'Chargement de la cohorte…');
        try {
            const result = await api('/rest/v1/rpc/get_guide_candidate_dashboard', {
                method: 'POST',
                body: { p_candidate_id: null }
            });
            if (generation !== requestGeneration) return;
            candidates = Array.isArray(result.candidates) ? result.candidates : [];
            await enrichCandidatePseudonyms();
            if (candidates.length) {
                const candidateIds = candidates.map(function (candidate) {
                    return encodeURIComponent(candidate.candidate.id);
                });
                const multiSubmissions = await api('/rest/v1/doctrine_submissions?select=id,user_id,concours,voie,specialite,type_document,dossier_ref,file_path,statut,note_simulee,commentaire_og,created_at&user_id=in.(' +
                    candidateIds.join(',') + ')&order=created_at.desc');
                candidates.forEach(function (candidate) {
                    const doctrine = candidate.doctrine || (candidate.doctrine = {});
                    doctrine.multi_submissions = multiSubmissions.filter(function (submission) {
                        return String(submission.user_id) === String(candidate.candidate.id);
                    });
                });
            }
            const submissionIds = candidates.flatMap(function (candidate) {
                return (candidate.doctrine?.submissions || []).map(function (submission) { return submission.id; });
            }).filter(Boolean);
            if (submissionIds.length) {
                try {
                    const structuredReviews = await api('/rest/v1/fiche_reviews?select=submission_id,guide_id,grade,form_grade,content_grade,status,comment,form_observations,form_evidence,rubric_scores,rubric_observations,rubric_evidence&submission_id=in.(' +
                        submissionIds.map(encodeURIComponent).join(',') + ')');
                    const structuredRows = Array.isArray(structuredReviews) ? structuredReviews : [];
                    const reviewsBySubmission = new Map();
                    structuredRows.forEach(function (review) {
                        const key = String(review.submission_id);
                        if (!reviewsBySubmission.has(key)) reviewsBySubmission.set(key, []);
                        reviewsBySubmission.get(key).push(review);
                    });
                    candidates.forEach(function (candidate) {
                        (candidate.doctrine?.submissions || []).forEach(function (submission) {
                            const rows = reviewsBySubmission.get(String(submission.id)) || [];
                            const reviews = Array.isArray(submission.reviews) ? submission.reviews : [];
                            // Le RPC de cohorte peut ne pas inclure les avis dans submission.reviews.
                            // La requête REST est déjà filtrée par les droits RLS du guide connecté :
                            // on rattache donc les avis visibles à leur fiche, même si le RPC a omis guide_id.
                            if (!reviews.length && rows.length) {
                                submission.reviews = rows.slice();
                            } else {
                                reviews.forEach(function (review) {
                                    const structured = rows.find(function (row) {
                                        return String(row.guide_id) === String(review.guide_id);
                                    }) || (rows.length === 1 ? rows[0] : null);
                                    if (structured) {
                                        ['grade', 'form_grade', 'content_grade', 'status', 'comment',
                                            'rubric_scores', 'jury_checklist', 'reviewed_at']
                                            .forEach(function (key) {
                                                if (structured[key] !== undefined && structured[key] !== null) {
                                                    review[key] = structured[key];
                                                }
                                            });
                                        review.guide_id = review.guide_id || structured.guide_id;
                                        review.form_observations = structured.form_observations || '';
                                        review.form_evidence = structured.form_evidence || '';
                                        review.rubric_observations = structured.rubric_observations || {};
                                        review.rubric_evidence = structured.rubric_evidence || {};
                                    }
                                });
                            }
                            submission.rubricFeedbackLoaded = rows.length > 0 ||
                                reviews.length === 0;
                        });
                    });
                    const incomplete = candidates.some(function (candidate) {
                        return (candidate.doctrine?.submissions || []).some(function (submission) {
                            return submission.rubricFeedbackLoaded !== true;
                        });
                    });
                    if (incomplete) {
                        setStatus(status, 'Certaines évaluations BM4 n’ont pas pu être relues intégralement. Leur modification est bloquée pour protéger les observations existantes.', 'error');
                    }
                } catch (reviewError) {
                    candidates.forEach(function (candidate) {
                        (candidate.doctrine?.submissions || []).forEach(function (submission) {
                            submission.rubricFeedbackLoaded = false;
                        });
                    });
                    console.warn('Chargement des observations structurées BM4 indisponible ; modification des évaluations bloquée.', reviewError);
                    setStatus(status, 'Impossible de relire les observations BM4. Les évaluations sont temporairement verrouillées pour éviter tout écrasement.', 'error');
                }
            }
            await Promise.all(candidates.map(enrichCandidateProgress));
            if (generation !== requestGeneration) return;
            if (!candidates.some(function (candidate) { return candidate.candidate.id === selectedCandidateId; })) {
                selectedCandidateId = '';
            }
            if (result.guide) {
                const guideName = [result.guide.grade, result.guide.name].filter(Boolean).join(' ');
                const identity = document.getElementById('guideIdentityBadge');
                if (identity) identity.textContent = 'Guide : ' + (guideName || 'profil non renseigné');
            }
            renderCohort();
            setStatus(status, candidates.length ? '' : 'Aucun candidat rattaché à votre cohorte.');
        } catch (error) {
            if (generation !== requestGeneration) return;
            setStatus(status, error.message || 'Chargement de la cohorte impossible.', 'error');
        }
    }

    function activateTab(tabName) {
        document.querySelectorAll('[data-guide-tab]').forEach(function (button) {
            const active = button.dataset.guideTab === tabName;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('[data-guide-panel]').forEach(function (panel) {
            const active = panel.dataset.guidePanel === tabName;
            panel.classList.toggle('is-active', active);
            panel.hidden = !active;
        });
    }

    function relativeStorageUrl(signedUrl) {
        if (/^https?:\/\//i.test(signedUrl)) return signedUrl;
        if (signedUrl.startsWith('/storage/v1/')) return new URL(signedUrl, auth.url).href;
        if (signedUrl.startsWith('/object/')) return new URL('/storage/v1' + signedUrl, auth.url).href;
        if (signedUrl.startsWith('object/')) return new URL('/storage/v1/' + signedUrl, auth.url).href;
        return new URL(signedUrl, auth.url).href;
    }

    async function openSubmission(candidate, submission) {
        const status = document.getElementById('guideStatus');
        try {
            const path = submission.storage_path.split('/').map(encodeURIComponent).join('/');
            const signed = await api('/storage/v1/object/sign/candidate-fiches/' + path, {
                method: 'POST',
                body: { expiresIn: 300 }
            });
            const signedUrl = signed.signedURL || signed.signedUrl;
            if (!signedUrl) throw new Error('URL PDF signée manquante dans la réponse Storage.');
            let viewer = null;
            // Ouvrir la visionneuse dans la fenêtre la plus haute pour qu'elle passe
            // au premier plan, même lorsque le Module 8 est affiché dans une iframe.
            try {
                if (window.top && window.top.DoctrineViewer) viewer = window.top.DoctrineViewer;
            } catch (_) {}
            if (!viewer) {
                try {
                    if (window.parent && window.parent.DoctrineViewer) viewer = window.parent.DoctrineViewer;
                } catch (_) {}
            }
            if (!viewer && window.DoctrineViewer) viewer = window.DoctrineViewer;
            if (!viewer || typeof viewer.openSignedPdf !== 'function') {
                throw new Error('La visionneuse PDF est indisponible. Rechargez la page.');
            }
            const title = candidateName(candidate.candidate) + ' — ' +
                (submission.submission_type === 'support_oral' ? 'Support oral' : 'Fiche de proposition') +
                ' — Dossier ' + submission.dossier;
            await viewer.openSignedPdf(relativeStorageUrl(signedUrl), title, '8');
            setStatus(status, '');
        } catch (error) {
            setStatus(status, error.message || 'Ouverture sécurisée du PDF impossible.', 'error');
        }
    }

    function renderReviewCriteria(submission, review) {
        const container = document.getElementById('guideReviewCriteria');
        const notice = document.getElementById('guideReviewLegacyNotice');
        if (!container) return;
        const rubric = rubricFor(submission);
        const scores = review?.rubric_scores && typeof review.rubric_scores === 'object'
            ? review.rubric_scores
            : {};
        container.replaceChildren();
        rubric.criteria.forEach(function (criterion) {
            const label = element('label', 'guide-review-criterion');
            label.appendChild(element('span', '', criterion.label + ' — /' + criterion.max));
            const input = document.createElement('input');
            input.type = 'number';
            input.min = '0';
            input.max = String(criterion.max);
            input.step = '0.01';
            input.required = true;
            input.dataset.rubricScore = criterion.key;
            input.setAttribute('aria-label', criterion.label + ' sur ' + criterion.max);
            const savedScore = Number(scores[criterion.key]);
            if (scores[criterion.key] !== undefined && Number.isFinite(savedScore) &&
                savedScore >= 0 && savedScore <= criterion.max) {
                input.value = String(savedScore);
            }
            label.appendChild(input);
            const feedback = element('div', 'guide-review-criterion-feedback');
            const observation = document.createElement('textarea');
            observation.rows = 2;
            observation.maxLength = 500;
            observation.placeholder = criterion.group === 'form'
                ? 'Observation du critère Forme — obligatoire'
                : 'Observation du critère';
            observation.dataset.rubricObservation = criterion.key;
            observation.setAttribute('aria-label', criterion.group === 'form'
                ? 'Observation du critère Forme — obligatoire'
                : 'Observation — ' + criterion.label);
            observation.required = criterion.group === 'form';
            observation.value = String(review?.rubric_observations?.[criterion.key] || '');
            const evidence = document.createElement('textarea');
            evidence.rows = 2;
            evidence.maxLength = 300;
            evidence.placeholder = criterion.group === 'form'
                ? 'Indice documentaire du critère Forme — obligatoire (page, passage, référence)'
                : 'Indice documentaire vérifiable (page, passage, référence)';
            evidence.dataset.rubricEvidence = criterion.key;
            evidence.setAttribute('aria-label', criterion.group === 'form'
                ? 'Indice documentaire du critère Forme — obligatoire'
                : 'Indice — ' + criterion.label);
            evidence.required = criterion.group === 'form';
            evidence.value = String(review?.rubric_evidence?.[criterion.key] || '');
            feedback.append(observation, evidence);
            label.appendChild(feedback);
            container.appendChild(label);
        });
        if (notice) {
            const isLegacyReview = reviewGrade(review) !== null && Object.keys(scores).length === 0;
            notice.hidden = !isLegacyReview;
            notice.textContent = isLegacyReview
                ? 'Cette évaluation antérieure ne contient pas le détail de la grille. Renseignez les critères ci-dessus pour la mettre à jour.'
                : '';
        }
        const weight = document.getElementById('guideReviewWeight');
        if (weight) {
            weight.textContent = 'Coefficient ' + rubric.coefficient + ' sur 7 pour cette fiche. La synthèse est calculée ainsi : (note écrite × 5 + note orale × 2) / 7.';
        }
    }

    function automaticJuryChecklist(submission, rubricScores) {
        const type = submission?.submission_type || 'proposition';
        const checklist = JURY_CHECKLISTS[type] || JURY_CHECKLISTS.proposition;
        const scoreMap = JURY_CHECKLIST_SCORE_MAP[type] || {};
        const rubric = REVIEW_RUBRICS[type] || REVIEW_RUBRICS.proposition;
        const result = {};
        checklist.forEach(function (item) { result[item.key] = false; });
        rubric.criteria.forEach(function (criterion) {
            const rawScore = rubricScores?.[criterion.key];
            if (rawScore === undefined || rawScore === null || rawScore === '') return;
            const score = Number(rawScore);
            if (!Number.isFinite(score) || score < 0 || score > criterion.max) return;
            if (score >= criterion.max * 0.75) {
                (scoreMap[criterion.key] || []).forEach(function (key) {
                    result[key] = true;
                });
            }
        });
        return result;
    }

    function syncAutomaticJuryChecklist() {
        if (!activeReviewSubmission) return;
        const totals = collectReviewScores();
        const suggested = automaticJuryChecklist(activeReviewSubmission, totals.rubricScores);
        const container = document.getElementById('guideJuryChecklistItems');
        if (!container) return;
        container.querySelectorAll('[data-jury-checklist]').forEach(function (input) {
            if (input.dataset.juryManual === 'true') return;
            input.checked = suggested[input.dataset.juryChecklist] === true;
        });
    }

    function renderJuryChecklist(submission, review) {
        const container = document.getElementById('guideJuryChecklistItems');
        if (!container) return;
        const checklist = JURY_CHECKLISTS[submission?.submission_type] || JURY_CHECKLISTS.proposition;
        const saved = review?.jury_checklist && typeof review.jury_checklist === 'object'
            ? review.jury_checklist
            : {};
        // Ignore les anciennes clés de sous-points oraux : seules les clés
        // du référentiel actuellement affiché peuvent restaurer un état manuel.
        const hasSavedChecklist = checklist.some(function (item) {
            return Object.prototype.hasOwnProperty.call(saved, item.key);
        });
        const initial = hasSavedChecklist
            ? saved
            : automaticJuryChecklist(submission, review?.rubric_scores || {});
        container.replaceChildren();
        checklist.forEach(function (item) {
            const label = element('label', 'guide-jury-check-item');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.dataset.juryChecklist = item.key;
            input.checked = initial[item.key] === true;
            if (hasSavedChecklist) input.dataset.juryManual = 'true';
            input.addEventListener('change', function () {
                input.dataset.juryManual = 'true';
            });
            input.setAttribute('aria-label', item.label);
            label.append(input, element('span', '', item.label));
            container.appendChild(label);
        });
    }

    function collectJuryChecklist(submission) {
        const type = submission?.submission_type;
        const allowedItems = JURY_CHECKLISTS[type];
        const container = document.getElementById('guideJuryChecklistItems');
        const checklist = {};
        if (!allowedItems || !container) return checklist;
        const allowedKeys = new Set(allowedItems.map(function (item) { return item.key; }));
        container.querySelectorAll('[data-jury-checklist]').forEach(function (input) {
            const key = input.dataset.juryChecklist;
            if (allowedKeys.has(key)) checklist[key] = input.checked;
        });
        return checklist;
    }

    function collectReviewScores() {
        const rubric = rubricFor(activeReviewSubmission);
        const rubricScores = {};
        const rubricObservations = {};
        const rubricEvidence = {};
        let formGrade = 0;
        let contentGrade = 0;
        let complete = true;
        rubric.criteria.forEach(function (criterion) {
            const input = document.querySelector('[data-rubric-score="' + criterion.key + '"]');
            const value = input?.value ?? '';
            if (value === '') {
                complete = false;
                return;
            }
            const score = Number(value);
            if (!Number.isFinite(score) || score < 0 || score > criterion.max) {
                complete = false;
                return;
            }
            rubricScores[criterion.key] = score;
            const observation = document.querySelector('[data-rubric-observation="' + criterion.key + '"]');
            const evidence = document.querySelector('[data-rubric-evidence="' + criterion.key + '"]');
            rubricObservations[criterion.key] = String(observation?.value || '').trim();
            rubricEvidence[criterion.key] = String(evidence?.value || '').trim();
            if (criterion.group === 'form') formGrade += score;
            else contentGrade += score;
        });
        const firstCriterion = rubric.criteria.find(function (criterion) { return criterion.group === 'form'; });
        const formFeedbackComplete = Boolean(firstCriterion && rubricObservations[firstCriterion.key] && rubricEvidence[firstCriterion.key]);
        return {
            rubricScores: rubricScores,
            rubricObservations: rubricObservations,
            rubricEvidence: rubricEvidence,
            formGrade: Math.round(formGrade * 100) / 100,
            contentGrade: Math.round(contentGrade * 100) / 100,
            grade: Math.round((formGrade + contentGrade) * 100) / 100,
            complete: complete && Object.keys(rubricScores).length === rubric.criteria.length &&
                formFeedbackComplete
        };
    }

    function openReview(candidate, submission) {
        if (submission.rubricFeedbackLoaded !== true) {
            setStatus(document.getElementById('guideReviewStatus'),
                'Évaluation non modifiable : rechargez la cohorte pour relire les observations BM4 avant toute sauvegarde.', 'error');
            return;
        }
        const generation = ++aiCorrectionGeneration;
        reviewContextGeneration += 1;
        reviewEditGeneration = 0;
        activeReviewCandidate = candidate;
        activeReviewSubmission = submission;
        const dialog = document.getElementById('guideReviewDialog');
        const title = document.getElementById('guideReviewTitle');
        const reviewStatus = document.getElementById('guideReviewStatus');
        const aiResult = document.getElementById('guideAiCorrectionResult');
        const review = (submission.reviews || [])[0] || {};
        const rubric = rubricFor(submission);
        if (title) title.textContent = candidateName(candidate.candidate) + ' — ' +
            rubric.label + ' — Dossier ' + submission.dossier;
        document.getElementById('guideReviewSubmissionId').value = submission.id;
        renderReviewCriteria(submission, review);
        renderJuryChecklist(submission, review);
        document.querySelectorAll('[data-rubric-score]').forEach(function (input) {
            input.addEventListener('input', syncAutomaticJuryChecklist);
        });
        if (aiResult) {
            aiResult.replaceChildren();
            aiResult.hidden = true;
        }
        document.getElementById('guideReviewDecision').value = ['valide', 'a_reprendre', 'en_attente'].includes(review.status) ? review.status : 'valide';
        document.getElementById('guideReviewComment').value = review.comment || '';
        const formObservationFields = document.getElementById('guideFormObservationFields');
        const formObservation = document.getElementById('guideFormObservation');
        const formEvidence = document.getElementById('guideFormEvidence');
        if (formObservationFields) formObservationFields.hidden = true;
        if (formObservation) formObservation.value = review.form_observations || '';
        if (formEvidence) formEvidence.value = review.form_evidence || '';
        savedReviewReport = review.status === 'valide' && review.reviewed_at
            ? createReviewReport(candidate, submission, review, review.reviewed_at)
            : null;
        const downloadButton = document.getElementById('guideDownloadReview');
        if (downloadButton) downloadButton.hidden = !savedReviewReport || !savedReviewReport.evaluations.length;
        const finalExportButton = document.getElementById('guideExportFinalCandidate');
        if (finalExportButton) finalExportButton.hidden = !savedReviewReport || !savedReviewReport.candidateName || savedReviewReport.weightedGrade === null;
        refreshAiCombinedGridButton(candidate, submission);
        const saveButton = document.querySelector('#guideReviewForm button[type="submit"]');
        if (saveButton) saveButton.disabled = false;
        updateFinalGrade();
        setStatus(reviewStatus, '');
        if (dialog && !dialog.open) dialog.showModal();
        return generation;
    }

    function suggestionRubricDetails(suggestion) {
        const observations = {};
        const evidence = {};
        const rubric = REVIEW_RUBRICS[suggestion.submission_type] || REVIEW_RUBRICS.proposition;
        rubric.criteria.forEach(function (criterion, index) {
            const item = suggestion.criteria?.[index] || {};
            observations[criterion.key] = String(item.observation || '').trim();
            evidence[criterion.key] = String(item.evidence || '').trim();
        });
        if (suggestion.submission_type === 'proposition') {
            observations.form = String(suggestion.form_observations || '').trim();
            evidence.form = String(suggestion.form_evidence || '').trim();
        }
        return { observations: observations, evidence: evidence };
    }

    function aiCriteriaForDisplay(suggestion) {
        return Array.isArray(suggestion.criteria) ? suggestion.criteria.slice() : [];
    }

    function formatAiFeedback(suggestion) {
        const lines = aiCriteriaForDisplay(suggestion).map(function (criterion) {
            return [
                criterion.label + ' : ' + criterion.grade + ' / ' + criterion.max_grade,
                'Justification : ' + (criterion.justification || criterion.observation || 'Non renseignée'),
                'Éléments de la fiche : ' + (criterion.evidence || 'non repéré'),
            ].join('\n');
        });
        if (suggestion.preliminary_checks) {
            lines.unshift(
                'Contrôles préalables — anonymat : ' + suggestion.preliminary_checks.anonymity,
                'Contrôles préalables — complétude : ' + suggestion.preliminary_checks.completeness,
                'Contrôles préalables — similitudes : ' + suggestion.preliminary_checks.similarity,
                'Autres alertes : ' + suggestion.preliminary_checks.other_alerts
            );
        }
        lines.push('Points forts : ' + (suggestion.strengths || []).join('; '));
        lines.push('Axes de progrès : ' + (suggestion.improvements || []).join('; '));
        lines.push('Synthèse : ' + suggestion.overall_comment);
        if (suggestion.submission_type === 'support_oral') lines.push('Comparaison avec la fiche écrite : ' + (suggestion.anti_copy_analysis || 'Non renseignée'));
        return lines.join('\n\n');
    }


    function markReviewDirty() {
        reviewEditGeneration += 1;
        savedReviewReport = null;
        const downloadButton = document.getElementById('guideDownloadReview');
        if (downloadButton) downloadButton.hidden = true;
        const finalExportButton = document.getElementById('guideExportFinalCandidate');
        if (finalExportButton) finalExportButton.hidden = true;
    }

    function renderAiCorrection(suggestion) {
        const panel = document.getElementById('guideAiCorrectionResult');
        if (!panel) return;
        panel.replaceChildren();
        panel.hidden = false;
        panel.appendChild(element('h3', '', 'ÉVALUATION IA — ' +
            (suggestion.submission_type === 'support_oral' ? 'Fichette orale' : 'Fiche de proposition')));
        panel.appendChild(element('p', 'guide-ai-disclaimer',
            'Dossier ' + (activeReviewSubmission?.dossier || 'non renseigné') + ' · Candidat : ' +
            candidateName(activeReviewCandidate)));
        if (suggestion.preliminary_checks) {
            panel.appendChild(element('h4', '', 'Contrôles préalables et alertes à vérifier'));
            const checks = element('div', 'guide-ai-preliminary-checks');
            [
                ['Anonymat', suggestion.preliminary_checks.anonymity],
                ['Complétude', suggestion.preliminary_checks.completeness],
                ['Similitudes et reprises', suggestion.preliminary_checks.similarity],
                ['Autres alertes', suggestion.preliminary_checks.other_alerts]
            ].forEach(function (entry) {
                const card = element('article', 'guide-ai-preliminary-check');
                card.appendChild(element('strong', '', entry[0]));
                card.appendChild(element('p', '', entry[1] || 'Non renseigné'));
                checks.appendChild(card);
            });
            panel.appendChild(checks);
        }
        if (Array.isArray(suggestion.reference_sources)) {
            panel.appendChild(element('h4', '', 'Références documentaires effectivement transmises'));
            const refs = element('ul', 'guide-ai-reference-list');
            suggestion.reference_sources.forEach(function (source) {
                refs.appendChild(element('li', '', (source.category ? source.category + ' — ' : '') + source.name));
            });
            panel.appendChild(refs);
        }
        if (!suggestion.readable) {
            panel.append(element('p', 'guide-ai-disclaimer', 'Aucune note n’est reprise : vérification manuelle nécessaire.'),
                element('p', '', suggestion.limitations || 'Document incomplet ou illisible.'));
            return;
        }
        const criteria = element('div', 'guide-ai-criteria');
        aiCriteriaForDisplay(suggestion).forEach(function (criterion) {
            const item = element('article', 'guide-ai-criterion-card');
            item.appendChild(element('strong', 'guide-ai-criterion-title',
                criterion.label + ' — ' + criterion.grade + ' / ' + criterion.max_grade));
            [
                ['Justification de la note', criterion.justification || criterion.observation],
                ['Éléments précis de la fiche', criterion.evidence],
            ].forEach(function (entry) {
                if (!entry[1]) return;
                item.appendChild(element('h5', '', entry[0]));
                item.appendChild(element('p', 'guide-ai-criterion-observation', entry[1]));
            });
            criteria.appendChild(item);
        });
        const total = suggestion.total_grade === undefined
            ? (Number(suggestion.form_grade || 0) + Number(suggestion.content_grade || 0))
            : suggestion.total_grade;
        const currentCoefficient = suggestion.submission_type === 'support_oral' ? 2 : 5;
        const otherType = suggestion.submission_type === 'support_oral' ? 'proposition' : 'support_oral';
        const dossierSubmissions = (activeReviewCandidate?.doctrine?.submissions || []).filter(function (item) {
            return String(item.dossier) === String(activeReviewSubmission?.dossier);
        });
        const otherSubmission = dossierSubmissions.find(function (item) { return item.submission_type === otherType; });
        const otherReview = (otherSubmission?.reviews || [])[0];
        const otherGrade = otherReview?.status === 'valide' ? reviewGrade(otherReview) : null;
        const weightedPoints = otherGrade === null ? null :
            Math.round((total * currentCoefficient + otherGrade * (7 - currentCoefficient)) * 100) / 100;
        const weightedGrade = weightedPoints === null ? null :
            Math.round((weightedPoints / 7) * 100) / 100;
        const maxFirst = 6;
        panel.append(
            element('p', 'guide-ai-disclaimer',
                'Évaluation indicative générée par IA — validation finale réservée à l’Officier Guide. Aucune décision définitive n’est prise par l’IA.'),
            element('p', '', 'Total proposé : ' + total + ' / 20 · Premier critère : ' +
                suggestion.form_grade + ' / ' + maxFirst + ' · Fiabilité estimée : ' + (suggestion.confidence || 'non précisée')),
            element('p', '', weightedPoints === null
                ? 'Synthèse pondérée : en attente de la note validée de l’autre fiche.'
                : 'Synthèse indicative croisée : ' + weightedPoints + ' / 140 · moyenne pondérée ' + weightedGrade + ' / 20 (note IA de la fiche en cours + note validée par l’Officier Guide pour l’autre fiche).'),
            criteria,
            element('h4', '', 'Points forts'),
            element('p', '', (suggestion.strengths || []).join(' · ') || 'Non précisés'),
            element('h4', '', 'Axes prioritaires d’amélioration'),
            element('p', '', (suggestion.improvements || []).join(' · ') || 'Non précisés'),
            element('h4', '', 'Synthèse'),
            element('p', '', suggestion.overall_comment || 'Non renseignée'),
            ...(suggestion.submission_type === 'support_oral' ? [
                element('h4', '', 'Comparaison avec la fiche écrite'),
                element('p', '', suggestion.reference_written_found
                    ? (suggestion.anti_copy_analysis || 'Comparaison réalisée, sans détail supplémentaire.')
                    : 'Aucune fiche écrite archivée exploitable : comparaison impossible.')
            ] : [])
        );
        // Le résultat IA est exporté uniquement dans la grille PDF officielle.
    }

    async function runAiCorrection(candidate, submission, button) {
        const generation = openReview(candidate, submission);
        const status = document.getElementById('guideReviewStatus');
        const panel = document.getElementById('guideAiCorrectionResult');
        const dialog = document.getElementById('guideReviewDialog');
        const saveButton = document.querySelector('#guideReviewForm button[type="submit"]');
        if (button) {
            button.disabled = true;
            button.textContent = 'ÉVALUATION IA EN COURS…';
        }
        if (saveButton) saveButton.disabled = true;
        if (panel) {
            panel.replaceChildren(element('p', '', 'Analyse du PDF par Google Gemini…'));
            panel.hidden = false;
        }
        if (submission.submission_type !== 'proposition' && submission.submission_type !== 'support_oral') {
            if (panel) panel.hidden = true;
            if (button) button.disabled = false;
            if (saveButton) saveButton.disabled = false;
            setStatus(status, 'La correction IA est réservée aux fiches de proposition et aux fichette(s) orales.', 'error');
            return;
        }
        setStatus(status, submission.submission_type === 'support_oral'
            ? 'La fichette orale est transmise à Google Gemini pour préparer une proposition de correction.'
            : 'La fiche de proposition est transmise à Google Gemini pour préparer une proposition de correction.');
        try {
            const suggestion = await api('/functions/v1/correct-fiche-ai', {
                method: 'POST',
                body: { submission_id: submission.id }
            });
            if (suggestion.readable) {
                const commentField = document.getElementById('guideReviewComment');
                if (commentField) {
                    const existingComment = String(commentField.value || '').split('ÉVALUATION IA — SYNTHÈSE')[0].trim();
                    const aiFeedbackComment = [
                        'ÉVALUATION IA — SYNTHÈSE',
                        'Points forts : ' + (suggestion.strengths || []).join('\n- '),
                        'Axes de progrès : ' + (suggestion.improvements || []).join('\n- '),
                        'Synthèse : ' + (suggestion.overall_comment || ''),
                        'Évaluation indicative — validation finale réservée à l’Officier Guide.'
                    ].join('\n\n');
                    commentField.value = (existingComment ? existingComment + '\n\n' : '') + aiFeedbackComment;
                }
            }
            if (generation !== aiCorrectionGeneration || !dialog.open ||
                document.getElementById('guideReviewSubmissionId').value !== submission.id) return;
            if (suggestion.readable) {
                rubricFor(submission).criteria.forEach(function (criterion, index) {
                    const input = document.querySelector('[data-rubric-score="' + criterion.key + '"]');
                    const suggestedCriterion = suggestion.criteria[index];
                    if (input && suggestedCriterion) input.value = String(suggestedCriterion.grade);
                });
                const structured = suggestionRubricDetails(suggestion);
                Object.keys(structured.observations).forEach(function (key) {
                    const observation = document.querySelector('[data-rubric-observation="' + key + '"]');
                    const evidence = document.querySelector('[data-rubric-evidence="' + key + '"]');
                    if (observation) observation.value = structured.observations[key];
                    if (evidence) evidence.value = structured.evidence[key];
                });
                markReviewDirty();
                updateFinalGrade();
                if (submission.submission_type === 'proposition') {
                    const formObservation = document.getElementById('guideFormObservation');
                    const formEvidence = document.getElementById('guideFormEvidence');
                    if (formObservation) formObservation.value = String(suggestion.form_observations || '').trim();
                    if (formEvidence) formEvidence.value = String(suggestion.form_evidence || '').trim();
                }
            }
            renderAiCorrection(suggestion);
            if (suggestion.readable) {
                const totals = collectReviewScores();
                const firstCriterion = rubricFor(submission).criteria.find(function (criterion) {
                    return criterion.group === 'form';
                });
                if (!totals.complete) {
                    throw new Error('Évaluation IA non enregistrée : une ou plusieurs notes de critères sont absentes ou invalides.');
                }
                if (firstCriterion && (!totals.rubricObservations[firstCriterion.key] || !totals.rubricEvidence[firstCriterion.key])) {
                    throw new Error('Évaluation IA non enregistrée : l’annotation et la preuve du premier critère sont obligatoires.');
                }
                const commentField = document.getElementById('guideReviewComment');
                const aiComment = String(commentField?.value || '').trim();
                const saved = await api('/rest/v1/fiche_reviews?on_conflict=submission_id%2Cguide_id', {
                    method: 'POST',
                    prefer: 'resolution=merge-duplicates,return=representation',
                    body: {
                        submission_id: submission.id,
                        form_grade: totals.formGrade,
                        content_grade: totals.contentGrade,
                        grade: totals.grade,
                        rubric_scores: totals.rubricScores,
                        rubric_observations: totals.rubricObservations,
                        rubric_evidence: totals.rubricEvidence,
                        jury_checklist: collectJuryChecklist(submission),
                        form_observations: submission.submission_type === 'proposition'
                            ? String(totals.rubricObservations.form || '').trim() : '',
                        form_evidence: submission.submission_type === 'proposition'
                            ? String(totals.rubricEvidence.form || '').trim() : '',
                        status: 'en_attente',
                        comment: aiComment
                    }
                });
                const savedRow = Array.isArray(saved) ? saved[0] : null;
                if (!savedRow || !String(savedRow.comment || '').includes(AI_REVIEW_MARKER) ||
                    reviewGrade(savedRow) === null) {
                    throw new Error('Gemini a répondu, mais l’enregistrement de l’évaluation IA n’a pas pu être confirmé. Le bouton reste réactivable.');
                }
                submission.reviews = [savedRow];
                submission.rubricFeedbackLoaded = true;
                if (button) {
                    button.textContent = 'ÉVALUATION IA — EFFECTUÉE';
                    button.disabled = true;
                    button.classList.add('guide-ai-completed');
                    button.title = 'Évaluation IA enregistrée et en attente de vérification par l’Officier Guide.';
                }
                renderCohort();
                refreshAiCombinedGridButton(candidate, submission);
                setStatus(status, 'Évaluation IA enregistrée. Vérification et validation finale réservées à l’Officier Guide. Aucun document n’a été téléchargé.', 'success');
            } else {
                setStatus(status, 'Le PDF ne peut pas être évalué automatiquement. Vérifiez-le manuellement.', 'error');
            }
        } catch (error) {
            if (generation !== aiCorrectionGeneration || !dialog.open) return;
            if (panel) panel.hidden = true;
            setStatus(status, error.status === 502 || error.status === 503
                ? "Service IA temporairement indisponible. Votre fiche n'a pas été corrigée. Vous pouvez réessayer ultérieurement."
                : (error.message || 'Correction IA impossible.'), 'error');
        } finally {
            if (button && !hasSavedAiEvaluation((submission.reviews || [])[0])) {
                button.disabled = false;
                button.textContent = 'ÉVALUATION IA';
                button.classList.remove('guide-ai-completed');
            }
            if (generation === aiCorrectionGeneration && saveButton) saveButton.disabled = false;
        }
    }

    function updateFinalGrade() {
        const totals = collectReviewScores();
        const formGrade = document.getElementById('guideFormGrade');
        const contentGrade = document.getElementById('guideContentGrade');
        if (formGrade) formGrade.value = totals.complete ? String(totals.formGrade) : '';
        if (contentGrade) contentGrade.value = totals.complete ? String(totals.contentGrade) : '';
        const output = document.getElementById('guideFinalGrade');
        if (output) output.textContent = totals.complete
            ? totals.grade.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' / 20'
            : 'À compléter / 20';
    }

    function extractFeedbackSection(comment, label, nextLabels) {
        const source = String(comment || '')
            // Normalise les retours à la ligne enregistrés littéralement sous la forme « \n ».
            .replace(/\\r\\n|\\n|\\r/g, '\n');
        const startPattern = new RegExp('(?:^|\n)' + label + '\\s*:\\s*', 'i');
        const match = startPattern.exec(source);
        if (!match) return '';
        const tail = source.slice(match.index + match[0].length);
        const stopLabels = [...nextLabels, 'Comparaison avec la fiche écrite'];
        const stop = new RegExp('\n(?:' + stopLabels.join('|') + ')\\s*:', 'i').exec(tail);
        return (stop ? tail.slice(0, stop.index) : tail).trim();
    }

    function criterionObservation(comment, label) {
        const line = String(comment || '').split(/\r?\n/).find(function (item) {
            return item.trim().toLowerCase().startsWith(String(label || '').trim().toLowerCase() + ' :');
        });
        if (!line) return '';
        const separator = line.indexOf(' — ');
        return separator >= 0 ? line.slice(separator + 3).trim() : '';
    }

    function createReviewReport(candidate, submission, review, reviewedAt) {
        const guideBadge = document.getElementById('guideIdentityBadge');
        const submissions = (candidate.doctrine?.submissions || []).filter(function (item) {
            return String(item.dossier) === String(submission.dossier) &&
                (item.submission_type === 'proposition' || item.submission_type === 'support_oral');
        });
        const includeAiSaved = arguments.length > 4 && arguments[4]?.includeAiSaved === true;
        const evaluations = submissions.map(function (item) {
            const saved = item.id === submission.id ? review : (item.reviews || [])[0];
            const eligible = saved && (saved.status === 'valide' || (includeAiSaved && hasSavedAiEvaluation(saved)));
            if (!eligible || reviewGrade(saved) === null) return null;
            const rubric = rubricFor(item);
            return {
                type: item.submission_type,
                label: rubric.label,
                grade: reviewGrade(saved),
                rubricScores: saved.rubric_scores || {},
                rubricObservations: saved.rubric_observations || {},
                rubricEvidence: saved.rubric_evidence || {},
                criteria: rubric.criteria,
                juryChecklist: (JURY_CHECKLISTS[item.submission_type] || []).map(function (checklistItem) {
                    return {
                        key: checklistItem.key,
                        label: checklistItem.label,
                        checked: Boolean(saved.jury_checklist && saved.jury_checklist[checklistItem.key])
                    };
                }),
                comment: saved.comment || '',
                formObservations: saved.form_observations || saved.rubric_observations?.form || saved.rubric_observations?.operatoire_forme || '',
                formEvidence: saved.form_evidence || saved.rubric_evidence?.form || saved.rubric_evidence?.operatoire_forme || '',
                reviewedAt: saved.reviewed_at || reviewedAt || new Date().toISOString()
            };
        }).filter(Boolean);
        const proposition = evaluations.find(function (item) { return item.type === 'proposition'; });
        const oral = evaluations.find(function (item) { return item.type === 'support_oral'; });
        const weightedPoints = proposition && oral
            ? Math.round((proposition.grade * 5 + oral.grade * 2) * 100) / 100
            : null;
        const weightedGrade = weightedPoints === null
            ? null
            : Math.round((weightedPoints / 7) * 100) / 100;
        // Les points forts restent rattachés à leur fiche d'origine :
        // fiche de proposition (fiche DR) et fichette orale sont présentées séparément.
        const propositionStrengths = proposition
            ? extractFeedbackSection(proposition.comment, 'Points forts', ['Axes de progrès', 'Axes d’amélioration'])
            : '';
        const oralStrengths = oral
            ? extractFeedbackSection(oral.comment, 'Points forts', ['Axes de progrès', 'Axes d’amélioration'])
            : '';
        const strengths = [
            propositionStrengths ? 'FICHE DR — FICHE DE PROPOSITION\n' + propositionStrengths : '',
            oralStrengths ? 'FICHE DR — FICHE SUPPORT ORAL\n' + oralStrengths : ''
        ].filter(Boolean).join('\n\n');
        // Les axes prioritaires restent eux aussi rattachés à leur fiche d'origine.
        const propositionImprovements = proposition
            ? extractFeedbackSection(proposition.comment, 'Axes de progrès', ['Synthèse', 'Points forts'])
                || extractFeedbackSection(proposition.comment, 'Axes d’amélioration', ['Synthèse', 'Points forts'])
            : '';
        const oralImprovements = oral
            ? extractFeedbackSection(oral.comment, 'Axes de progrès', ['Synthèse', 'Points forts'])
                || extractFeedbackSection(oral.comment, 'Axes d’amélioration', ['Synthèse', 'Points forts'])
            : '';
        const improvements = [
            propositionImprovements ? 'FICHE DR — FICHE DE PROPOSITION\n' + propositionImprovements : '',
            oralImprovements ? 'FICHE DR — FICHE SUPPORT ORAL\n' + oralImprovements : ''
        ].filter(Boolean).join('\n\n');
        return {
            candidateName: candidatePseudonym(candidate.candidate),
            specialty: candidate.candidate.specialty || candidate.candidate.specialty_label || '',
            dossier: String(submission.dossier),
            subject: submission.subject || submission.title || 'Évaluation BM4',
            guideName: guideBadge ? guideBadge.textContent.replace(/^Guide\s*:\s*/i, '').trim() : 'Non renseigné',
            evaluations: evaluations,
            weightedGrade: weightedGrade,
            weightedPoints: weightedPoints,
            strengths: strengths,
            improvements: improvements,
            exportedAt: formatDate(new Date().toISOString())
        };
    }

    function refreshAiCombinedGridButton(candidate, submission) {
        const button = document.getElementById('guideDownloadAiCombinedGrid');
        if (!button) return;
        const dossier = (candidate.doctrine?.submissions || []).filter(function (item) {
            return String(item.dossier) === String(submission.dossier);
        });
        const proposition = dossier.find(function (item) { return item.submission_type === 'proposition'; });
        const oral = dossier.find(function (item) { return item.submission_type === 'support_oral'; });
        const propositionSaved = hasSavedAiEvaluation((proposition?.reviews || [])[0]);
        const oralSaved = hasSavedAiEvaluation((oral?.reviews || [])[0]);
        const hasPseudonym = Boolean(candidatePseudonym(candidate.candidate));
        button.hidden = !(propositionSaved && oralSaved && hasPseudonym);
        button.disabled = !(propositionSaved && oralSaved && hasPseudonym);
        button.title = hasPseudonym
            ? 'Télécharger la grille officielle préremplie à partir des deux évaluations IA enregistrées.'
            : 'Le pseudonyme du candidat doit être renseigné dans son profil pour nommer la grille.';
    }

    async function downloadAiCombinedGrid() {
        const button = document.getElementById('guideDownloadAiCombinedGrid');
        const status = document.getElementById('guideReviewStatus');
        if (!activeReviewCandidate || !activeReviewSubmission || !button) return;
        const currentCandidate = candidates.find(function (item) {
            return String(item.candidate.id) === String(activeReviewCandidate.candidate.id);
        }) || activeReviewCandidate;
        const currentSubmission = (currentCandidate.doctrine?.submissions || []).find(function (item) {
            return String(item.id) === String(activeReviewSubmission.id);
        }) || activeReviewSubmission;
        const proposition = (currentCandidate.doctrine?.submissions || []).find(function (item) {
            return String(item.dossier) === String(currentSubmission.dossier) && item.submission_type === 'proposition';
        });
        const oral = (currentCandidate.doctrine?.submissions || []).find(function (item) {
            return String(item.dossier) === String(currentSubmission.dossier) && item.submission_type === 'support_oral';
        });
        if (!hasSavedAiEvaluation((proposition?.reviews || [])[0]) ||
            !hasSavedAiEvaluation((oral?.reviews || [])[0])) {
            setStatus(status, 'La grille complète nécessite les deux évaluations IA enregistrées.', 'error');
            return;
        }
        if (!candidatePseudonym(currentCandidate.candidate)) {
            setStatus(status, 'Téléchargement impossible : le pseudonyme du candidat est absent de son profil.', 'error');
            return;
        }
        button.disabled = true;
        try {
            const report = createReviewReport(currentCandidate, currentSubmission,
                (currentSubmission.reviews || [])[0] || {}, new Date().toISOString(), { includeAiSaved: true });
            if (report.evaluations.length !== 2) {
                throw new Error('Les deux évaluations enregistrées ne sont pas disponibles pour remplir la grille.');
            }
            report.subject = (report.subject || 'Évaluation BM4') + ' — grille préremplie par IA à vérifier par l’Officier Guide';
            report.evaluations.forEach(function (evaluation) {
                evaluation.comment = 'PROPOSITION IA — À VÉRIFIER ET À VALIDER PAR L’OFFICIER GUIDE.\n\n' + evaluation.comment;
            });
            const { createOfficialBm4Pdf } = await import('./bm4-official-pdf.mjs');
            const pdf = await createOfficialBm4Pdf(report);
            const url = URL.createObjectURL(pdf);
            const link = element('a');
            const safePseudo = candidatePseudonym(currentCandidate.candidate)
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidat';
            link.href = url;
            link.download = 'Grille_Evaluation_BM4_' + safePseudo + '_Dossier_' + report.dossier + '.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
            setStatus(status, 'Grille officielle préremplie téléchargée. Vérification et validation Officier Guide obligatoires.', 'success');
        } catch (error) {
            console.error('Téléchargement de la grille BM4 préremplie impossible.', error);
            setStatus(status, error.message || 'Téléchargement de la grille impossible.', 'error');
        } finally {
            button.disabled = false;
        }
    }

    async function downloadReviewReport() {
        const button = document.getElementById('guideDownloadReview');
        const status = document.getElementById('guideReviewStatus');
        if (!savedReviewReport || !button) return;
        button.disabled = true;
        try {
            if (!savedReviewReport.evaluations.length) {
                throw new Error('Aucune évaluation validée par l’Officier Guide à exporter.');
            }
            const { createOfficialBm4Pdf } = await import('./bm4-official-pdf.mjs');
            const pdf = await createOfficialBm4Pdf(savedReviewReport);
            const url = URL.createObjectURL(pdf);
            const link = element('a');
            const filename = savedReviewReport.candidateName
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidat';
            const suffix = savedReviewReport.weightedGrade === null
                ? (savedReviewReport.evaluations[0].type === 'proposition' ? 'Ecrit_C5' : 'Oral_C2')
                : 'Complet_C5_C2';
            link.href = url;
            link.download = 'Compte_rendu_BM4_Dossier_' + filename + '_' + savedReviewReport.dossier + '_' + suffix + '.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
            setStatus(status, 'Grille BM4 officielle téléchargée.', 'success');
        } catch (error) {
            console.error('Génération de la grille BM4 officielle impossible.', error);
            setStatus(status, error.message || 'Génération de la grille BM4 impossible.', 'error');
        } finally {
            button.disabled = false;
        }
    }

    async function exportFinalCandidateEvaluation() {
        const button = document.getElementById('guideExportFinalCandidate');
        const status = document.getElementById('guideReviewStatus');
        if (!savedReviewReport || !button) return;
        if (!savedReviewReport.candidateName ||
            savedReviewReport.weightedGrade === null ||
            !savedReviewReport.evaluations.some(function (item) { return item.type === 'proposition'; }) ||
            !savedReviewReport.evaluations.some(function (item) { return item.type === 'support_oral'; })) {
            setStatus(status, 'L’évaluation finale nécessite la validation de la fiche de proposition et de la fichette orale.', 'error');
            return;
        }
        button.disabled = true;
        try {
            const { createOfficialBm4Pdf } = await import('./bm4-official-pdf.mjs');
            const pdf = await createOfficialBm4Pdf(savedReviewReport);
            const url = URL.createObjectURL(pdf);
            const link = element('a');
            const filename = savedReviewReport.candidateName
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidat';
            link.href = url;
            link.download = 'Evaluation_finale_BM4_' + filename + '_Dossier_' + savedReviewReport.dossier + '.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
            setStatus(status, 'Évaluation finale BM4 exportée. Le PDF peut être transmis au candidat.', 'success');
        } catch (error) {
            console.error('Export de l’évaluation finale impossible.', error);
            setStatus(status, error.message || 'Export de l’évaluation finale impossible.', 'error');
        } finally {
            button.disabled = false;
        }
    }

    async function saveReview(event) {
        event.preventDefault();
        const form = event.currentTarget;
        if (!form.reportValidity()) return;
        const submissionId = document.getElementById('guideReviewSubmissionId').value;
        const status = document.getElementById('guideReviewStatus');
        if (!activeReviewSubmission || activeReviewSubmission.rubricFeedbackLoaded !== true) {
            setStatus(status, 'Enregistrement bloqué : les observations structurées BM4 n’ont pas été relues avec succès. Rechargez la cohorte avant de réessayer.', 'error');
            return;
        }
        if (!JURY_CHECKLISTS[activeReviewSubmission.submission_type] ||
            String(activeReviewSubmission.id) !== String(submissionId)) {
            setStatus(status, 'La fiche sélectionnée ne correspond plus à l’évaluation ouverte. Fermez puis rouvrez la fiche.', 'error');
            return;
        }
        const totals = collectReviewScores();
        const firstCriterion = rubricFor(activeReviewSubmission).criteria.find(function (criterion) {
            return criterion.group === 'form';
        });
        if (firstCriterion && (!totals.rubricObservations[firstCriterion.key] || !totals.rubricEvidence[firstCriterion.key])) {
            setStatus(status,
                'Pour le premier critère, renseignez obligatoirement une annotation et un indice documentaire vérifiable (page, passage ou référence).',
                'error');
            const observation = document.querySelector('[data-rubric-observation="' + firstCriterion.key + '"]');
            const evidence = document.querySelector('[data-rubric-evidence="' + firstCriterion.key + '"]');
            if (observation && !observation.value.trim()) observation.focus();
            else if (evidence) evidence.focus();
            return;
        }
        if (!totals.complete) {
            setStatus(status, 'Renseignez une note valide pour chaque critère de la grille.', 'error');
            return;
        }
        const button = form.querySelector('button[type="submit"]');
        const contextGeneration = reviewContextGeneration;
        const editGeneration = reviewEditGeneration;
        const comment = document.getElementById('guideReviewComment').value.trim();
        const formObservations = activeReviewSubmission.submission_type === 'proposition'
            ? String(totals.rubricObservations.form || '').trim() : '';
        const formEvidence = activeReviewSubmission.submission_type === 'proposition'
            ? String(totals.rubricEvidence.form || '').trim() : '';
        const decision = document.getElementById('guideReviewDecision').value;
        const juryChecklist = collectJuryChecklist(activeReviewSubmission);
        if (button) button.disabled = true;
        setStatus(status, 'Enregistrement de l’évaluation…');
        try {
            const savedReview = await api('/rest/v1/fiche_reviews?on_conflict=submission_id%2Cguide_id', {
                method: 'POST',
                prefer: 'resolution=merge-duplicates,return=representation',
                body: {
                    submission_id: submissionId,
                    form_grade: totals.formGrade,
                    content_grade: totals.contentGrade,
                    grade: totals.grade,
                    rubric_scores: totals.rubricScores,
                    rubric_observations: totals.rubricObservations,
                    rubric_evidence: totals.rubricEvidence,
                    jury_checklist: juryChecklist,
                    form_observations: formObservations,
                    form_evidence: formEvidence,
                    status: decision,
                    comment: comment
                }
            });
            const savedRow = Array.isArray(savedReview) ? savedReview[0] : null;
            if (contextGeneration === reviewContextGeneration && editGeneration === reviewEditGeneration &&
                activeReviewCandidate && activeReviewSubmission) {
                const finalReview = {
                    form_grade: savedRow?.form_grade ?? totals.formGrade,
                    content_grade: savedRow?.content_grade ?? totals.contentGrade,
                    grade: savedRow?.grade ?? totals.grade,
                    rubric_scores: savedRow?.rubric_scores ?? totals.rubricScores,
                    rubric_observations: savedRow?.rubric_observations ?? totals.rubricObservations,
                    rubric_evidence: savedRow?.rubric_evidence ?? totals.rubricEvidence,
                    jury_checklist: savedRow?.jury_checklist ?? juryChecklist,
                    form_observations: savedRow?.form_observations ?? formObservations,
                    form_evidence: savedRow?.form_evidence ?? formEvidence,
                    status: savedRow?.status ?? decision,
                    comment: savedRow?.comment ?? comment,
                    reviewed_at: savedRow?.reviewed_at || new Date().toISOString()
                };
                savedReviewReport = finalReview.status === 'valide'
                    ? createReviewReport(activeReviewCandidate, activeReviewSubmission, finalReview, finalReview.reviewed_at)
                    : null;
                const downloadButton = document.getElementById('guideDownloadReview');
                if (downloadButton) {
                    downloadButton.hidden = !savedReviewReport || !savedReviewReport.evaluations.length;
                }
                const finalExportButton = document.getElementById('guideExportFinalCandidate');
                if (finalExportButton) {
                    finalExportButton.hidden = !savedReviewReport || !savedReviewReport.candidateName || savedReviewReport.weightedGrade === null;
                }
                setStatus(status, finalReview.status === 'valide'
                    ? 'Évaluation validée et enregistrée.'
                    : finalReview.status === 'en_attente'
                        ? 'Évaluation enregistrée en attente de vérification et de validation par l’Officier Guide.'
                        : 'Évaluation enregistrée comme « à reprendre ». Aucun PDF officiel ne peut être édité avant validation.', 'success');

            } else if (contextGeneration === reviewContextGeneration) {
                setStatus(status, 'Évaluation enregistrée. Enregistrez les modifications en cours pour télécharger le compte rendu.', 'success');
            }
            await loadDashboard();
            if (activeReviewCandidate && activeReviewSubmission) {
                const refreshedCandidate = candidates.find(function (item) {
                    return String(item.candidate.id) === String(activeReviewCandidate.candidate.id);
                });
                const refreshedSubmission = (refreshedCandidate?.doctrine?.submissions || []).find(function (item) {
                    return String(item.id) === String(activeReviewSubmission.id);
                });
                if (refreshedCandidate && refreshedSubmission) {
                    activeReviewCandidate = refreshedCandidate;
                    activeReviewSubmission = refreshedSubmission;
                    refreshAiCombinedGridButton(refreshedCandidate, refreshedSubmission);

                    // Reconstituer le rapport après rechargement : il doit intégrer
                    // les deux fiches du dossier et leurs validations réellement enregistrées.
                    const refreshedReview = (refreshedSubmission.reviews || [])[0] || null;
                    savedReviewReport = refreshedReview && refreshedReview.status === 'valide'
                        ? createReviewReport(
                            refreshedCandidate,
                            refreshedSubmission,
                            refreshedReview,
                            refreshedReview.reviewed_at || new Date().toISOString()
                        )
                        : null;

                    const resultButton = document.getElementById('guideDownloadReview');
                    if (resultButton) {
                        resultButton.hidden = !savedReviewReport || !savedReviewReport.evaluations.length;
                    }
                    const finalButton = document.getElementById('guideExportFinalCandidate');
                    if (finalButton) {
                        finalButton.hidden = !savedReviewReport ||
                            !savedReviewReport.candidateName ||
                            savedReviewReport.weightedGrade === null ||
                            !savedReviewReport.evaluations.some(function (item) { return item.type === 'proposition'; }) ||
                            !savedReviewReport.evaluations.some(function (item) { return item.type === 'support_oral'; });
                    }
                }
            }
            const launchParams = new URLSearchParams(window.location.search);
            const guideAction = launchParams.get('guide_action') || '';
            if (guideAction) {
                const candidateId = launchParams.get('candidate_id') || '';
                const submissionId = launchParams.get('submission_id') || '';
                const candidate = candidates.find(function (item) {
                    return String(item.candidate.id) === candidateId;
                });
                const submission = candidate && (candidate.doctrine?.submissions || []).find(function (item) {
                    return String(item.id) === submissionId;
                });
                if (candidate && submission &&
                    (submission.submission_type === 'proposition' || submission.submission_type === 'support_oral')) {
                    selectedCandidateId = candidateId;
                    renderCohort();
                    if (guideAction === 'open') {
                        await openSubmission(candidate, submission);
                    } else if (guideAction === 'evaluate') {
                        openReview(candidate, submission);
                    } else if (guideAction === 'correct') {
                        runAiCorrection(candidate, submission, null);
                    } else {
                        setStatus(status, 'Action demandée non reconnue.', 'error');
                    }
                } else {
                    setStatus(status, 'Fiche introuvable dans la cohorte ou type de document non autorisé.', 'error');
                }
            }
            await loadGuideCourses();
        } catch (error) {
            setStatus(status, error.message || 'Enregistrement de l’évaluation impossible.', 'error');
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function saveAdmission(event) {
        event.preventDefault();
        const form = event.currentTarget;
        if (!form.reportValidity() || !selectedCandidateId) return;
        const scoreValue = document.getElementById('guideCcpmScore').value;
        const nextOralValue = document.getElementById('guideNextOral').value;
        const status = document.getElementById('guideAdmissionStatus');
        const button = form.querySelector('button[type="submit"]');
        if (button) button.disabled = true;
        setStatus(status, 'Enregistrement du suivi admission…');
        try {
            const row = {
                candidate_id: selectedCandidateId,
                ccpm_date: document.getElementById('guideCcpmDate').value || null,
                ccpm_score: scoreValue === '' ? null : Number(scoreValue),
                ccpm_validated: document.getElementById('guideCcpmValidated').checked,
                mock_orals_done: Number(document.getElementById('guideOralsDone').value || 0),
                mock_orals_target: Number(document.getElementById('guideOralsTarget').value || 4),
                next_oral_date: nextOralValue ? new Date(nextOralValue).toISOString() : null,
                guide_notes: document.getElementById('guideNotes').value.trim()
            };
            await api('/rest/v1/candidate_admission_tracking?on_conflict=candidate_id', {
                method: 'POST',
                prefer: 'resolution=merge-duplicates,return=representation',
                body: row
            });
            setStatus(status, 'Suivi admission enregistré.', 'success');
            await loadDashboard();
            await loadGuideCourses();
            if (window.parent !== window) {
                window.parent.postMessage({ type: 'doctrine:guide-review-saved' }, window.location.origin);
            }
        } catch (error) {
            setStatus(status, error.message || 'Enregistrement du suivi admission impossible.', 'error');
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function searchCandidates(event) {
        event.preventDefault();
        const form = event.currentTarget;
        if (!form.reportValidity()) return;
        const query = document.getElementById('guideCandidateSearch').value.trim().toUpperCase();
        const contest = document.getElementById('guideAssignContest').value;
        const status = document.getElementById('guideSearchStatus');
        const results = document.getElementById('guideSearchResults');
        results.replaceChildren();
        const item = element('article', 'guide-search-result');
        const description = element('div');
        description.appendChild(element('strong', '', 'Code candidat'));
        description.appendChild(element('small', '', query));
        const attach = element('button', 'guide-button guide-button-primary', 'Rattacher ce code');
        attach.type = 'button';
        attach.addEventListener('click', function () { assignCandidate(query, contest, attach); });
        item.append(description, attach);
        results.appendChild(item);
        setStatus(status, 'Vérifiez que ce code vous a bien été communiqué par le candidat.');
    }

    async function assignCandidate(candidateCode, contest, button) {
        button.disabled = true;
        const status = document.getElementById('guideSearchStatus');
        setStatus(status, 'Rattachement du candidat…');
        try {
            const candidateId = await api('/rest/v1/rpc/assign_guide_candidate_by_code', {
                method: 'POST',
                body: { p_code: candidateCode, p_concours: contest }
            });
            if (typeof candidateId !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidateId)) {
                throw new Error('Le service de rattachement a retourné un identifiant candidat invalide.');
            }
            selectedCandidateId = candidateId;
            document.getElementById('guideCandidateFilter').value = '';
            document.getElementById('guideAssignDialog').close();
            await loadDashboard();
            setStatus(document.getElementById('guideStatus'), 'Candidat rattaché à votre cohorte.', 'success');
        } catch (error) {
            button.disabled = false;
            setStatus(status, error.message || 'Rattachement impossible.', 'error');
        }
    }

    const GUIDE_COURSES_ENDPOINT = '/rest/v1/guide_course_catalog';

    function normalizeDriveUrl(value) {
        const url = String(value || '').trim();
        if (!/^https:\/\/(?:drive\.google\.com|docs\.google\.com)\//i.test(url)) {
            throw new Error('Saisissez un lien Google Drive ou Google Docs valide en HTTPS.');
        }
        return url;
    }

    function driveDownloadUrl(value) {
        const url = normalizeDriveUrl(value);
        const match = url.match(/\/(?:file|document|spreadsheets|presentation|forms)\/d\/([a-zA-Z0-9_-]+)/);
        const queryId = new URL(url).searchParams.get('id');
        const id = match ? match[1] : queryId;
        return id ? 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(id) : url;
    }

    function renderGuideCourses(rows) {
        const list = document.getElementById('guideCourseList');
        const empty = document.getElementById('guideCourseEmpty');
        if (!list) return;
        list.replaceChildren();
        const courses = Array.isArray(rows) ? rows : [];
        if (empty) empty.hidden = courses.length > 0;
        const groups = new Map();
        courses.forEach(function (course) {
            const category = String(course.category || 'Sans catégorie');
            if (!groups.has(category)) groups.set(category, []);
            groups.get(category).push(course);
        });
        Array.from(groups.keys()).sort(function (a, b) { return a.localeCompare(b, 'fr'); })
            .forEach(function (category) {
                const group = element('section', 'guide-course-category-group');
                const heading = element('h3', 'guide-course-group-title', category);
                const count = element('span', 'guide-course-group-count', String(groups.get(category).length) + ' cours');
                heading.appendChild(count);
                group.appendChild(heading);
                groups.get(category).forEach(function (course) {
                    const item = element('article', 'guide-course-card');
                    const content = element('div', 'guide-course-card-content');
                    content.appendChild(element('h4', '', course.title));
                    if (course.description) content.appendChild(element('p', 'guide-course-description', course.description));
                    const actions = element('div', 'guide-course-actions');
                    const download = element('a', 'guide-course-download', 'Télécharger');
                    download.href = driveDownloadUrl(course.drive_url);
                    download.setAttribute('download', '');
                    download.rel = 'noopener noreferrer';
                    actions.appendChild(download);
                    if (isAdminUser) {
                        const edit = element('button', 'guide-button', 'Modifier');
                        edit.type = 'button';
                        edit.addEventListener('click', function () { openGuideCourseForm(course); });
                        const remove = element('button', 'guide-button', 'Supprimer');
                        remove.type = 'button';
                        remove.addEventListener('click', function () { deleteGuideCourse(course); });
                        actions.append(edit, remove);
                    }
                    item.append(content, actions);
                    group.appendChild(item);
                });
                list.appendChild(group);
            });
    }

    async function loadGuideCourses() {
        const status = document.getElementById('guideCourseStatus');
        setStatus(status, 'Chargement du catalogue…');
        try {
            const rows = await api(GUIDE_COURSES_ENDPOINT + '?select=id,title,category,description,drive_url,created_at&order=category.asc,title.asc');
            renderGuideCourses(rows);
            setStatus(status, '');
        } catch (error) {
            setStatus(status, error.message || 'Chargement du catalogue impossible.', 'error');
        }
    }

    function openGuideCourseForm(course) {
        if (!isAdminUser) return;
        const form = document.getElementById('guideCourseForm');
        form.reset();
        document.getElementById('guideCourseId').value = course?.id || '';
        document.getElementById('guideCourseName').value = course?.title || '';
        document.getElementById('guideCourseCategory').value = course?.category || '';
        document.getElementById('guideCourseDescription').value = course?.description || '';
        document.getElementById('guideCourseDriveUrl').value = course?.drive_url || '';
        document.getElementById('guideCourseDialogTitle').textContent = course ? 'Modifier un cours' : 'Ajouter un cours';
        setStatus(document.getElementById('guideCourseFormStatus'), '');
        document.getElementById('guideCourseDialog').showModal();
    }

    async function saveGuideCourse(event) {
        event.preventDefault();
        if (!isAdminUser) return;
        const form = event.currentTarget;
        if (!form.reportValidity()) return;
        const id = document.getElementById('guideCourseId').value;
        const status = document.getElementById('guideCourseFormStatus');
        const button = form.querySelector('button[type="submit"]');
        const payload = {
            title: document.getElementById('guideCourseName').value.trim(),
            category: document.getElementById('guideCourseCategory').value.trim(),
            description: document.getElementById('guideCourseDescription').value.trim(),
            drive_url: normalizeDriveUrl(document.getElementById('guideCourseDriveUrl').value)
        };
        if (button) button.disabled = true;
        setStatus(status, 'Enregistrement du cours…');
        try {
            await api(GUIDE_COURSES_ENDPOINT + (id ? '?id=eq.' + encodeURIComponent(id) : ''), {
                method: id ? 'PATCH' : 'POST',
                prefer: 'return=representation',
                body: payload
            });
            document.getElementById('guideCourseDialog').close();
            await loadGuideCourses();
        } catch (error) {
            setStatus(status, error.message || 'Enregistrement du cours impossible.', 'error');
        } finally {
            if (button) button.disabled = false;
        }
    }

    async function deleteGuideCourse(course) {
        if (!isAdminUser) return;
        if (!window.confirm('Supprimer le cours « ' + course.title + ' » du catalogue ?')) return;
        try {
            await api(GUIDE_COURSES_ENDPOINT + '?id=eq.' + encodeURIComponent(course.id), { method: 'DELETE' });
            await loadGuideCourses();
        } catch (error) {
            setStatus(document.getElementById('guideCourseStatus'), error.message || 'Suppression impossible.', 'error');
        }
    }

    function bindPageEvents() {
        if (pageBindingsAttached) return;
        pageBindingsAttached = true;
        document.getElementById('guideRefresh')?.addEventListener('click', loadDashboard);
        document.getElementById('guideCourseAdd')?.addEventListener('click', function () { openGuideCourseForm(null); });
        document.getElementById('guideCourseForm')?.addEventListener('submit', saveGuideCourse);
        document.getElementById('guideCandidateFilter')?.addEventListener('change', function (event) {
            if (event.target.value) selectedCandidateId = event.target.value;
            renderCohort();
        });
        document.getElementById('guidePeriodFilter')?.addEventListener('change', renderCohort);
        document.getElementById('guideDetailCandidate')?.addEventListener('change', function (event) {
            selectedCandidateId = event.target.value;
            renderDetails();
        });
        document.querySelectorAll('[data-guide-tab]').forEach(function (button) {
            button.addEventListener('click', function () { activateTab(button.dataset.guideTab); });
        });
        document.getElementById('guideAdmissionForm')?.addEventListener('submit', saveAdmission);
        document.getElementById('guideReviewForm')?.addEventListener('submit', saveReview);
        document.getElementById('guideDownloadReview')?.addEventListener('click', downloadReviewReport);
        document.getElementById('guideDownloadAiCombinedGrid')?.addEventListener('click', downloadAiCombinedGrid);
        document.getElementById('guideExportFinalCandidate')?.addEventListener('click', exportFinalCandidateEvaluation);
        document.getElementById('guideReviewForm')?.addEventListener('input', function (event) {
            if (event.target.id === 'guideReviewSubmissionId') return;
            markReviewDirty();
            updateFinalGrade();
        });
        document.getElementById('guideReviewForm')?.addEventListener('change', function (event) {
            if (event.target.id === 'guideReviewSubmissionId') return;
            markReviewDirty();
            updateFinalGrade();
        });
        document.getElementById('guideReviewDialog')?.addEventListener('close', function () {
            aiCorrectionGeneration += 1;
        });
        document.getElementById('guideAssignOpen')?.addEventListener('click', function () {
            const dialog = document.getElementById('guideAssignDialog');
            document.getElementById('guideCandidateSearch').value = '';
            document.getElementById('guideAssignContest').value = 'BM4';
            document.getElementById('guideSearchResults').replaceChildren();
            setStatus(document.getElementById('guideSearchStatus'), '');
            dialog.showModal();
            document.getElementById('guideCandidateSearch').focus();
        });
        document.getElementById('guideAssignForm')?.addEventListener('submit', searchCandidates);
        document.querySelectorAll('[data-guide-close]').forEach(function (button) {
            button.addEventListener('click', function () {
                document.getElementById(button.dataset.guideClose)?.close();
            });
        });
        document.querySelectorAll('dialog.guide-dialog').forEach(function (dialog) {
            dialog.addEventListener('click', function (event) {
                if (event.target === dialog) dialog.close();
            });
        });
    }

    async function initializePage() {
        const status = document.getElementById('guideStatus');
        try {
            const access = await currentAccess();
            isAuthorized = Boolean(access && access.allowed);
            isAdminUser = Boolean(access && access.isAdmin);
            const adminControls = document.getElementById('guideCourseAdminControls');
            if (adminControls) adminControls.hidden = !isAdminUser;
            updateNavigation(isAuthorized);
            if (!isAuthorized) {
                if (accessState) {
                    accessState.querySelector('h1').textContent = access
                        ? 'Accès réservé aux comptes de spécialité OG, aux officiers guides et aux administrateurs.'
                        : 'Connexion DOCTRINE requise.';
                    accessState.querySelector('p').textContent = access
                        ? 'Votre compte doit avoir la spécialité OG ou le rôle guide/officier_guide.'
                        : 'Connectez-vous avec votre compte QCM-MAJOR, puis revenez dans cet espace.';
                }
                return;
            }
            if (app) app.hidden = false;
            if (accessState) accessState.hidden = true;
            bindPageEvents();
            await loadDashboard();
            await loadGuideCourses();
        } catch (error) {
            isAuthorized = false;
            updateNavigation(false);
            if (status) setStatus(status, error.message || 'Vérification des droits impossible.', 'error');
            if (accessState) {
                accessState.querySelector('h1').textContent = 'Vérification des droits impossible.';
                accessState.querySelector('p').textContent = error.message || 'Réessayez après connexion.';
            }
        }
    }

    if (nav) {
        updateNavigation(false);
        document.addEventListener('doctrine:login', function () {
            currentAccess().then(function (access) {
                isAuthorized = Boolean(access && access.allowed);
                updateNavigation(isAuthorized);
            }).catch(function (error) {
                console.error('Vérification du rôle guide impossible.', error);
                updateNavigation(false);
            });
        });
        document.addEventListener('doctrine:logout', function () {
            isAuthorized = false;
            updateNavigation(false);
        });
        currentAccess().then(function (access) {
            isAuthorized = Boolean(access && access.allowed);
            updateNavigation(isAuthorized);
        }).catch(function (error) {
            console.error('Vérification du rôle guide impossible.', error);
            updateNavigation(false);
        });
    }

    if (app) {
        document.addEventListener('doctrine:login', initializePage);
        document.addEventListener('doctrine:logout', function () {
            isAuthorized = false;
            isAdminUser = false;
            const adminControls = document.getElementById('guideCourseAdminControls');
            if (adminControls) adminControls.hidden = true;
            requestGeneration++;
            candidates = [];
            selectedCandidateId = '';
            if (app) app.hidden = true;
            if (accessState) {
                accessState.hidden = false;
                accessState.querySelector('h1').textContent = 'Session fermée.';
                accessState.querySelector('p').textContent = 'Reconnectez-vous avec un compte guide ou administrateur.';
            }
        });
        initializePage();
    }
})();
