/* Espace Officier Guide indépendant — ne modifie aucun module existant. */
(function () {
    'use strict';

    var root = null;
    var trigger = null;
    var dashboardMode = 'guide';
    var dashboardTitleNode = null;
    var dashboardSubtitleNode = null;
    var statusNode = null;
    var metricsNode = null;
    var coursesNode = null;
    var adminQueueNode = null;
    var adminQueueValues = Object.create(null);
    var exerciseLibraryNode = null;
    var exerciseLibraryEntryNode = null;
    var exerciseLibraryItems = [];
    var correctionLibraryItems = [];
    var EXERCISE_LEVELS = [
        { value: '1', label: '★ — Initiation', name: 'Initiation' },
        { value: '2', label: '★★ — Bases', name: 'Bases' },
        { value: '3', label: '★★★ — Approfondissement', name: 'Approfondissement' },
        { value: '4', label: '★★★★ — Défi', name: 'Défi' }
    ];
    var candidates = [];
    var courses = [];
    var odsSubmissions = [];
    var odsSubmissionsAvailable = true;
    var odsCandidateToOpen = null;
    var loading = false;
    var moduleEventsAvailable = true;
    var candidateCvs = Object.create(null);
    // Le statut de téléchargement est stocké directement sur le dépôt de CV.
    function hasDownloadedCv(candidateId, cv) {
        return !!(candidateId && cv && cv.downloaded_at && cv.downloaded_by);
    }

    function appendCandidateCvBadge(parent, candidate) {
        var candidateId = String(candidate && candidate.candidate && candidate.candidate.id || '');
        var cv = candidateId && candidateCvs[candidateId];
        if (!cv || hasDownloadedCv(candidateId, cv)) return null;
        var badge = node('span', 'og-dashboard-cv-status-badge', 'CV déposé');
        badge.dataset.cvBadgeCandidateId = candidateId;
        badge.setAttribute('role', 'status');
        badge.setAttribute('aria-label', 'CV déposé, à télécharger');
        parent.append(badge);
        return badge;
    }

    function refreshCandidateCvBadges(candidateId) {
        document.querySelectorAll('[data-cv-badge-candidate-id]').forEach(function (badge) {
            if (badge.dataset.cvBadgeCandidateId === String(candidateId)) badge.remove();
        });
        var remainingCvCount = Object.keys(candidateCvs).filter(function (id) {
            return !hasDownloadedCv(id, candidateCvs[id]);
        }).length;
        var cvBadge = metricsNode && metricsNode.querySelector('.og-dashboard-cv-pending-badge');
        if (cvBadge) {
            cvBadge.textContent = String(remainingCvCount);
            cvBadge.hidden = remainingCvCount === 0;
            cvBadge.setAttribute('aria-label', remainingCvCount + ' CV déposé(s) à télécharger');
        }
    }
    var adminCohortAssignments = [];
    var cvStatusAvailable = true;
    var progressRefreshTimer = null;
    var progressRefreshInFlight = false;
    var adminSignalementRefreshTimer = null;
    var adminRetexRefreshTimer = null;

    function auth() { return window.DoctrineAuth; }
    function node(tag, className, text) {
        var item = document.createElement(tag);
        if (className) item.className = className;
        if (text !== undefined && text !== null) item.textContent = text;
        return item;
    }
    function decodeClaims(token) {
        try {
            var part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
            return JSON.parse(decodeURIComponent(escape(atob(part))));
        } catch (_) { return null; }
    }
    // L'accès Officier Guide exige les deux conditions du compte :
    // rôle guide/officier_guide ET champ profiles.speciality exactement égal à OG.
    function currentGuideStatus() {
        if (!auth() || typeof auth().jeton !== 'function') return Promise.resolve(null);
        return auth().jeton().then(function (token) {
            var claims = token && decodeClaims(token);
            if (!claims || !claims.sub) return null;
            var meta = claims.app_metadata || {};
            // Les rôles d'accès sont exclusivement issus des métadonnées sécurisées.
            var role = String(meta.role || '').trim().toLowerCase();
            var guideRole = role === 'guide' || role === 'officier_guide';
            if (!guideRole) return false;

            return fetch(auth().url.replace(/\/$/, '') + '/rest/v1/profiles?id=eq.' +
                encodeURIComponent(claims.sub) + '&select=speciality', {
                method: 'GET',
                headers: {
                    apikey: auth().key,
                    Authorization: 'Bearer ' + token
                }
            }).then(function (response) {
                if (!response.ok) return false;
                return response.json().then(function (profiles) {
                    var profile = Array.isArray(profiles) ? profiles[0] : null;
                    return !!profile && String(profile.speciality || '').trim().toUpperCase() === 'OG';
                });
            }).catch(function () { return false; });
        }).catch(function () { return null; });
    }
    function guideAccess() {
        return currentGuideStatus();
    }
    function adminAccess() {
        if (!auth() || typeof auth().jeton !== 'function') return Promise.resolve(false);
        // Vérifier le rôle côté Supabase avec le même JWT que celui transmis
        // par QCM-MAJOR : le tableau de bord ne dépend pas d'un décodage local
        // potentiellement incomplet des claims.
        var controller = typeof AbortController === 'function' ? new AbortController() : null;
        var options = { method: 'POST', body: {} };
        if (controller) options.signal = controller.signal;
        var timeout;
        return Promise.race([
            api('rpc/doctrine_is_admin', options).then(function (allowed) { return allowed === true; }),
            new Promise(function (_, reject) {
                timeout = setTimeout(function () {
                    if (controller) controller.abort();
                    var error = new Error('La vérification des droits administrateur a expiré. Vérifiez la connexion puis réessayez.');
                    error.code = 'ADMIN_ACCESS_TIMEOUT';
                    reject(error);
                }, 12000);
            })
        ]).then(function (allowed) {
            clearTimeout(timeout);
            return allowed;
        }).catch(function (error) {
            clearTimeout(timeout);
            if (error && error.code === 'ADMIN_ACCESS_TIMEOUT') throw error;
            return !!(typeof auth().estAdmin === 'function' && auth().estAdmin());
        });
    }
    function isOgCandidate(candidate) {
        var identity = candidate && candidate.candidate || {};
        return String(identity.specialty || identity.speciality || '').trim().toUpperCase() === 'OG';
    }
    function candidateContestInfo(identity) {
        identity = identity || {};
        var contest = String(identity.concours || 'BM4').trim().toUpperCase();
        var track = String(identity.voie || '').trim().toUpperCase();
        var allowedTracks = {
            ODS: ['COA', 'CTA'],
            EMIA: ['EPREUVES', 'TITRES']
        };
        if (contest !== 'BM4' && contest !== 'ODS' && contest !== 'EMIA') {
            return { key: 'AUTRE', label: 'Concours non renseigné' };
        }
        if (contest === 'BM4') return { key: 'BM4', label: 'BM4' };
        if (allowedTracks[contest].includes(track)) {
            return { key: contest, label: contest + ' — ' + (track === 'EPREUVES' ? 'ÉPREUVES' : track) };
        }
        return { key: contest, label: contest + ' — voie non renseignée' };
    }
    function appendCandidateContestGroups(container, candidateList, onSelect, onRemove) {
        var groups = new Map();
        candidateList.forEach(function (candidate) {
            var identity = candidate && candidate.candidate || {};
            var info = candidateContestInfo(identity);
            if (!groups.has(info.key)) groups.set(info.key, { label: info.label, candidates: [] });
            groups.get(info.key).candidates.push(candidate);
        });
        var order = ['BM4', 'ODS', 'EMIA', 'AUTRE'];
        Array.from(groups.entries()).sort(function (first, second) {
            return order.indexOf(first[0]) - order.indexOf(second[0]);
        }).forEach(function (entry) {
            var group = entry[1];
            group.candidates.sort(function (first, second) {
                var a = first.candidate || {}; var b = second.candidate || {};
                return String(a.pseudo || a.name || a.email || '').localeCompare(
                    String(b.pseudo || b.name || b.email || ''), 'fr', { sensitivity: 'base' });
            });
            var details = node('details', 'og-dashboard-candidate-group og-dashboard-admin-cohort-contest');
            details.append(node('summary', 'og-dashboard-candidate-group-heading',
                group.label + ' — ' + group.candidates.length + ' candidat(s)'));
            var list = node('nav', 'og-qcm-candidate-list');
            list.setAttribute('aria-label', 'Candidats ' + group.label);
            group.candidates.forEach(function (candidate, index) {
                var identity = candidate.candidate || {};
                var button = node('button', 'og-qcm-candidate-button');
                button.type = 'button';
                button.dataset.candidateId = String(identity.id || '');
                button.append(node('strong', '', identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné'));
                appendCandidateCvBadge(button, candidate);
                button.append(node('span', '', [identity.email, identity.grade].filter(Boolean).join(' · ') || group.label));
                button.addEventListener('click', function () { onSelect(group.candidates, index); });
                if (typeof onRemove === 'function') {
                    var row = node('div', 'og-admin-cohort-candidate-row');
                    row.append(button);
                    var removeButton = node('button', 'og-admin-cohort-remove-button', 'Retirer');
                    removeButton.type = 'button';
                    removeButton.setAttribute('aria-label', 'Retirer ' + (identity.pseudo || identity.name || identity.email || 'ce candidat') + ' de cette cohorte');
                    removeButton.addEventListener('click', function (event) {
                        event.preventDefault();
                        event.stopPropagation();
                        onRemove(candidate, removeButton);
                    });
                    row.append(removeButton);
                    list.append(row);
                } else {
                    list.append(button);
                }
            });
            details.append(list);
            container.append(details);
        });
    }
    function appendAdminContestGroups(container, candidateList, onSelect) {
        function appendCandidateRows(target, matches, title, onCandidateSelect) {
            var list = node('nav', 'og-qcm-candidate-list');
            list.setAttribute('aria-label', title);
            if (!matches.length) list.append(node('p', 'og-qcm-empty', 'Aucun candidat dans cette catégorie.'));
            matches.forEach(function (candidate, index) {
                var identity = candidate.candidate || {};
                var button = node('button', 'og-qcm-candidate-button');
                button.type = 'button';
                button.dataset.candidateId = String(identity.id || '');
                button.append(node('strong', '', identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné'));
                appendCandidateCvBadge(button, candidate);
                button.append(node('span', '', [identity.email, identity.grade].filter(Boolean).join(' · ') || title));
                button.addEventListener('click', function () { if (onCandidateSelect) onCandidateSelect(index); else onSelect(matches, index); });
                list.append(button);
            });
            target.append(list);
        }
        [
            { key: 'BM4', title: 'CANDIDATS BM4' },
            { key: 'ODS', title: 'CANDIDATS ODS' },
            { key: 'EMIA', title: 'CANDIDATS EMIA' }
        ].forEach(function (definition) {
            var matches = candidateList.filter(function (candidate) {
                return candidateContestInfo(candidate && candidate.candidate || {}).key === definition.key;
            });
            matches.sort(function (first, second) {
                var a = first.candidate || {}; var b = second.candidate || {};
                return String(a.pseudo || a.name || a.email || '').localeCompare(
                    String(b.pseudo || b.name || b.email || ''), 'fr', { sensitivity: 'base' });
            });
            var section = node('details', 'og-dashboard-candidate-group og-dashboard-admin-cohort-contest');
            section.open = false;
            section.append(node('summary', 'og-dashboard-candidate-group-heading',
                definition.title + ' — ' + matches.length + ' candidat(s)'));
            if (definition.key === 'BM4') {
                var years = Array.from(new Set(matches.map(function (candidate) {
                    var year = Number(candidate.candidate && candidate.candidate.annee);
                    return Number.isInteger(year) && year >= 2000 && year <= 2100 ? String(year) : 'Année non renseignée';
                }))).sort(function (a, b) {
                    if (a === 'Année non renseignée') return 1;
                    if (b === 'Année non renseignée') return -1;
                    return Number(b) - Number(a);
                });
                years.forEach(function (year) {
                    var yearCandidates = matches.filter(function (candidate) {
                        var value = Number(candidate.candidate && candidate.candidate.annee);
                        var candidateYear = Number.isInteger(value) && value >= 2000 && value <= 2100
                            ? String(value) : 'Année non renseignée';
                        return candidateYear === year;
                    });
                    var yearSection = node('details', 'og-dashboard-candidate-group og-dashboard-admin-year-group');
                    yearSection.open = false;
                    yearSection.append(node('summary', 'og-dashboard-candidate-group-heading',
                        'ANNÉE ' + (year === 'Année non renseignée' ? year.toUpperCase() : year) +
                        ' — ' + yearCandidates.length + ' candidat(s)'));
                    var yearNavigator = node('div', 'og-candidate-stepper og-admin-year-stepper');
                    yearNavigator.setAttribute('aria-label', 'Navigation des candidats BM4 ' + year);
                    var yearPrevious = node('button', 'og-candidate-stepper-arrow', '‹');
                    yearPrevious.type = 'button';
                    yearPrevious.setAttribute('aria-label', 'Candidat précédent — ' + year);
                    var yearCurrent = node('div', 'og-candidate-stepper-current');
                    var yearName = node('strong', 'og-candidate-stepper-name', 'Aucun candidat');
                    var yearPosition = node('span', 'og-candidate-stepper-position', 'Candidat 0 / 0');
                    yearCurrent.append(yearName, yearPosition);
                    var yearNext = node('button', 'og-candidate-stepper-arrow', '›');
                    yearNext.type = 'button';
                    yearNext.setAttribute('aria-label', 'Candidat suivant — ' + year);
                    yearNavigator.append(yearPrevious, yearCurrent, yearNext);
                    var yearIndex = 0;
                    function selectYearCandidate(index) {
                        if (!yearCandidates.length) {
                            yearName.textContent = 'Aucun candidat';
                            yearPosition.textContent = 'Candidat 0 / 0';
                            yearPrevious.disabled = true;
                            yearNext.disabled = true;
                            return;
                        }
                        yearIndex = Math.max(0, Math.min(index, yearCandidates.length - 1));
                        var selectedIdentity = yearCandidates[yearIndex].candidate || {};
                        yearName.textContent = selectedIdentity.pseudo || selectedIdentity.name ||
                            selectedIdentity.email || 'Pseudo non renseigné';
                        yearPosition.textContent = 'Candidat ' + (yearIndex + 1) + ' / ' + yearCandidates.length;
                        yearPrevious.disabled = yearIndex === 0;
                        yearNext.disabled = yearIndex === yearCandidates.length - 1;
                        onSelect(yearCandidates, yearIndex);
                    }
                    yearPrevious.addEventListener('click', function () { selectYearCandidate(yearIndex - 1); });
                    yearNext.addEventListener('click', function () { selectYearCandidate(yearIndex + 1); });
                    yearSection.append(yearNavigator);
                    appendCandidateRows(yearSection, yearCandidates, 'Candidats BM4 — ' + year, selectYearCandidate);
                    section.append(yearSection);
                });
            } else {
                appendCandidateRows(section, matches, definition.title);
            }
            container.append(section);
        });
    }
    function dashboardScope() {
        return dashboardMode === 'admin' ? 'tous les candidats' : 'votre cohorte';
    }

    function applyGuideModuleVisibility() {
        // État sûr pendant la vérification : afficher les modules candidat 1 à 7,
        // garder le Module 8 et l’espace OG masqués jusqu’à confirmation OG.
        setGuideModulesHidden(false);
        var progressionCard = document.querySelector('.study-dashboard');
        if (progressionCard) progressionCard.hidden = true;
        currentGuideStatus().then(function (isGuide) {
            // Une session absente ou encore en cours de restauration ne doit jamais
            // réafficher les modules : attendre doctrine:login et une identité vérifiée.
            if (isGuide === null) return;
            setGuideModulesHidden(isGuide);
            document.body.classList.toggle('og-guide-entry-only', isGuide);
            if (progressionCard) progressionCard.hidden = isGuide;
            if (isGuide) renderGuideCorpus();
        });
    }

    function setGuideModulesHidden(isGuide) {
        // L'espace Officier Guide est une entrée autonome, hors de la barre
        // de navigation : celle-ci ne présente aucun module à ce profil.
        var moduleNav = document.querySelector('.main-wrapper > nav');
        if (moduleNav) moduleNav.hidden = !!isGuide;
        // Les candidats conservent les modules 1 à 7, mais ne voient jamais
        // le Module 8 réservé au parcours Officier Guide.
        var ids = ['1', '2', '3', '4', '5', '6', '7'];
        ids.forEach(function (id) {
            var button = document.getElementById('btn-mod' + id);
            if (!button) return;
            var item = button.closest('li') || button;
            item.hidden = !!isGuide;
            if (isGuide) item.style.setProperty('display', 'none', 'important');
            else item.style.removeProperty('display');
            button.setAttribute('aria-hidden', String(!!isGuide));
            button.tabIndex = isGuide ? -1 : 0;
        });

        // Le Module 8 ne doit jamais apparaître comme une entrée séparée :
        // un Officier Guide utilise uniquement son Espace Officier Guide.
        var module8Button = document.getElementById('btn-mod8');
        var module8Item = document.getElementById('guideModule8Nav') ||
            (module8Button && (module8Button.closest('li') || module8Button));
        if (module8Item) {
            module8Item.hidden = true;
            module8Item.style.setProperty('display', 'none', 'important');
        }
        if (module8Button) {
            module8Button.setAttribute('aria-hidden', 'true');
            module8Button.tabIndex = -1;
        }

        // Empêche les navigations intermodules depuis l'espace Officier Guide ;
        // les candidats ne peuvent pas non plus accéder au Module 8.
        document.querySelectorAll('.module-nav-button[onclick]').forEach(function (button) {
            var match = button.getAttribute('onclick').match(/navigateModule\(['"]module([1-8])['"]\)/);
            if (!match) return;
            var hidden = !!isGuide || (!isGuide && match[1] === '8');
            button.hidden = hidden;
            if (hidden) button.style.setProperty('display', 'none', 'important');
            else button.style.removeProperty('display');
            button.setAttribute('aria-hidden', String(hidden));
            button.tabIndex = hidden ? -1 : 0;
        });
    }
    function renderGuideCorpus() {
        var section = document.getElementById('corpusPreface');
        var box = section && section.querySelector('.preface-box');
        if (!box) return;
        box.replaceChildren();
        var paragraphs = [
            'Encadrer un candidat à un concours constitue un acte de commandement majeur. Au-delà du simple contrôle des connaissances, votre rôle d’officier guide est d’aider le candidat à changer de dimension : quitter sa posture de technicien expert pour adopter la hauteur de vue, l’esprit de synthèse et la capacité de conseil attendus d’un futur major ou officier issu du rang.'
        ];
        paragraphs.forEach(function (content) {
            var p = document.createElement('p');
            p.textContent = content;
            box.append(p);
        });
        var intro = document.createElement('p');
        intro.textContent = 'Pour optimiser son accompagnement, votre action s’articule autour de trois leviers décisifs :';
        box.append(intro);
        var list = document.createElement('ul');
        [
            ['Structurer la durée', 'en l’aidant à sanctuariser ses créneaux de travail et son entraînement physique malgré ses charges opérationnelles.'],
            ['Affûter la méthode', 'par la relecture exigeante de ses synthèses écrites et l’orientation vers les textes doctrinaux et réglementaires essentiels.'],
            ['Forger la posture', 'en organisant des entretiens blancs pour tester sa solidité face au jury et ancrer son positionnement de futur cadre supérieur.']
        ].forEach(function (entry) {
            var li = document.createElement('li');
            var strong = document.createElement('strong');
            strong.textContent = entry[0];
            li.append(strong, document.createTextNode(', ' + entry[1]));
            list.append(li);
        });
        box.append(list);
        var conclusion = document.createElement('p');
        conclusion.textContent = 'Votre exigence bienveillante et votre expérience du commandement sont les meilleurs catalyseurs de sa réussite. Soyez le guide qui transforme son potentiel en excellence.';
        box.append(conclusion);
        var signature = document.createElement('p');
        signature.style.textAlign = 'right';
        signature.style.marginTop = '20px';
        var author = document.createElement('strong');
        author.textContent = 'Major Dominique';
        signature.append(author, document.createElement('br'));
        var distinction = document.createElement('em');
        distinction.textContent = 'Officier guide BM2 et BM4';
        signature.append(distinction);
        box.append(signature);
    }
    function api(path, options) {
        options = options || {};
        return auth().jeton().then(function (token) {
            if (!token) throw new Error('Session expirée. Reconnectez-vous.');
            var headers = { apikey: auth().key, Authorization: 'Bearer ' + token };
            if (options.body !== undefined) headers['Content-Type'] = 'application/json';
            if (options.prefer) headers.Prefer = options.prefer;
            var request = {
                method: options.method || 'GET',
                headers: headers,
                body: options.body === undefined ? undefined : JSON.stringify(options.body)
            };
            if (options.signal) request.signal = options.signal;
            return fetch(auth().url.replace(/\/$/, '') + '/rest/v1/' + path, request);
        }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (payload) {
                if (!response.ok) {
                    var error = new Error(payload.message || payload.details || 'Erreur HTTP ' + response.status);
                    error.code = payload.code || '';
                    error.details = payload.details || '';
                    error.hint = payload.hint || '';
                    error.status = response.status;
                    throw error;
                }
                return payload;
            });
        });
    }
    function functionsApi(path, options) {
        options = options || {};
        return auth().jeton().then(function (token) {
            if (!token) throw new Error('Session expirée. Reconnectez-vous.');
            var headers = { apikey: auth().key, Authorization: 'Bearer ' + token };
            if (options.body !== undefined) headers['Content-Type'] = 'application/json';
            return fetch((auth().url.endsWith('/') ? auth().url.slice(0, -1) : auth().url) + path, {
                method: options.method || 'POST',
                headers: headers,
                body: options.body === undefined ? undefined : JSON.stringify(options.body)
            });
        }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (payload) {
                if (!response.ok) {
                    var error = new Error(payload.message || payload.msg || payload.error || 'Erreur fonction IA HTTP ' + response.status);
                    error.status = response.status;
                    throw error;
                }
                return payload;
            });
        });
    }
    function storageApi(path, options) {
        options = options || {};
        return auth().jeton().then(function (token) {
            if (!token) throw new Error('Session expirée. Reconnectez-vous.');
            var headers = { apikey: auth().key, Authorization: 'Bearer ' + token };
            if (options.body !== undefined) headers['Content-Type'] = 'application/json';
            return fetch(auth().url.replace(/\/$/, '') + '/storage/v1/' + path, {
                method: options.method || 'GET',
                headers: headers,
                body: options.body === undefined ? undefined : JSON.stringify(options.body)
            });
        }).then(function (response) {
            return response.json().catch(function () { return {}; }).then(function (payload) {
                if (!response.ok) throw new Error(payload.message || payload.error || 'Erreur stockage HTTP ' + response.status);
                return payload;
            });
        });
    }
    function setStatus(message, error) {
        statusNode.textContent = message || '';
        statusNode.classList.toggle('og-dashboard-error', !!error);
    }
    function safeDriveUrl(value) {
        var url = String(value || '').trim();
        if (!/^https:\/\/(?:drive\.google\.com|docs\.google\.com)\//i.test(url)) return '';
        return url;
    }
    function isDriveFolderUrl(value) {
        var url = safeDriveUrl(value);
        return !!url && /^https:\/\/drive\.google\.com\/drive\/folders\/[a-zA-Z0-9_-]+(?:[/?#]|$)/i.test(url);
    }
    function openDriveInViewer(value, title) {
        var viewer = window.DoctrineViewer;
        try { if (window.top && window.top.DoctrineViewer) viewer = window.top.DoctrineViewer; } catch (_) {}
        if (!viewer || typeof viewer.openDrive !== 'function' || !viewer.openDrive(value, title, 'exercices-corrections')) {
            if (statusNode) setStatus('La visionneuse intégrée est indisponible. Actualisez DOCTRINE puis réessayez.', true);
            return false;
        }
        return true;
    }
    function driveDownload(value) {
        var url = safeDriveUrl(value);
        if (!url) return '';
        var match = url.match(/\/(?:file|document|spreadsheets|presentation|forms)\/d\/([a-zA-Z0-9_-]+)/);
        var id = match ? match[1] : new URL(url).searchParams.get('id');
        return id ? 'https://drive.google.com/uc?export=download&id=' + encodeURIComponent(id) : url;
    }
    function candidateName(candidate) {
        var identity = candidate.candidate || {};
        return [identity.grade, identity.name].filter(Boolean).join(' ') || identity.email || 'Candidat';
    }
    function qcmResults(candidate) {
        return candidate.qcm && Array.isArray(candidate.qcm.results) ? candidate.qcm.results : [];
    }
    // La date d'activité doit aussi tenir compte des résultats QCM : le RPC
    // historique ne les intègre pas toujours dans doctrine.last_activity.
    function candidateLastActivity(candidate) {
        var doctrine = candidate && candidate.doctrine || {};
        var dates = [doctrine.last_activity, doctrine.last_sign_in_at];
        qcmResults(candidate || {}).forEach(function (result) { dates.push(result.created_at); });
        (Array.isArray(doctrine.progress_events) ? doctrine.progress_events : []).forEach(function (event) {
            dates.push(event.created_at);
        });
        (Array.isArray(doctrine.documents) ? doctrine.documents : []).forEach(function (documentView) {
            dates.push(documentView.opened_at);
        });
        (Array.isArray(doctrine.submissions) ? doctrine.submissions : []).forEach(function (submission) {
            dates.push(submission.created_at);
        });
        var timestamps = dates.map(function (value) { return value ? Date.parse(value) : NaN; })
            .filter(function (value) { return Number.isFinite(value); });
        return timestamps.length ? new Date(Math.max.apply(null, timestamps)).toISOString() : null;
    }
    function qcmAverage(candidate) {
        var scores = qcmResults(candidate).map(function (result) { return Number(result.score); })
            .filter(function (score) { return Number.isFinite(score); });
        return scores.length ? scores.reduce(function (sum, score) { return sum + score; }, 0) / scores.length : null;
    }
    function submissions(candidate) {
        return candidate.doctrine && Array.isArray(candidate.doctrine.submissions) ? candidate.doctrine.submissions : [];
    }
    function validSubmissions(candidate) {
        return submissions(candidate).filter(function (submission) {
            return (submission.reviews || []).some(function (review) { return review.status === 'valide'; });
        }).length;
    }
    function hasSavedAiEvaluation(review) {
        return Boolean(review && String(review.comment || '').includes('ÉVALUATION IA — SYNTHÈSE') &&
            review.grade !== null && review.grade !== undefined && review.grade !== '');
    }
    function pendingAiCorrectionCount(candidate) {
        return submissions(candidate).filter(function (submission) {
            if (submission.submission_type !== 'proposition' && submission.submission_type !== 'support_oral') return false;
            var reviews = Array.isArray(submission.reviews) ? submission.reviews : [];
            return !hasSavedAiEvaluation(reviews[0]) &&
                (!reviews.length || reviews.some(function (review) {
                    return !review.status || review.status === 'en_attente';
                }));
        }).length;
    }
    function candidateFollowUpStatus(candidate) {
        var score = qcmAverage(candidate);
        var activity = Date.parse(candidateLastActivity(candidate) || '');
        if (score !== null && score < 10) return { label: 'EN DIFFICULTÉ', className: 'is-danger', ready: false };
        if (score === null || !Number.isFinite(activity) || Date.now() - activity > 14 * 86400000) {
            return { label: 'À SURVEILLER', className: 'is-warning', ready: false };
        }
        return { label: 'PRÊT', className: 'is-ok', ready: true };
    }
    function candidateContestCode(identity) {
        var contest = String(identity && identity.concours || 'BM4').trim().toUpperCase();
        return ['BM4', 'ODS', 'EMIA'].includes(contest) ? contest : 'AUTRE';
    }
    function candidateContestLabel(identity) {
        var contest = candidateContestCode(identity);
        if (contest === 'AUTRE') return 'Non renseigné';
        var voie = String(identity && identity.voie || '').trim().toUpperCase();
        var allowedPathways = contest === 'ODS' ? ['COA', 'CTA']
            : contest === 'EMIA' ? ['EPREUVES', 'TITRES'] : [];
        return contest + (allowedPathways.includes(voie) ? ' — voie ' + voie : '');
    }
    function candidateSessionYearLabel(identity) {
        var contest = candidateContestCode(identity);
        return 'Année de session' + (contest === 'AUTRE' ? '' : ' ' + contest);
    }
    function groupCandidatesByContest(candidateList) {
        var grouped = new Map();
        candidateList.forEach(function (candidate) {
            var contest = candidateContestCode(candidate.candidate || {});
            if (!grouped.has(contest)) grouped.set(contest, []);
            grouped.get(contest).push(candidate);
        });
        return ['BM4', 'ODS', 'EMIA', 'AUTRE'].filter(function (contest) {
            return grouped.has(contest);
        }).map(function (contest) {
            return { contest: contest, candidates: grouped.get(contest) };
        });
    }
    function attention(candidate) {
        return !candidateFollowUpStatus(candidate).ready;
    }
    // Affiche systématiquement les six thèmes, même lorsqu'aucune note n'est enregistrée.
    function qcmThemeSummary(results) {
        var groups = Object.create(null);
        for (var number = 1; number <= 6; number += 1) {
            groups['theme-' + number] = { number: number, theme: 'Thème ' + number, scores: [], count: 0 };
        }
        // ALL est un thème transversal distinct des six thèmes numérotés.
        groups.all = { number: 7, theme: 'ALL', scores: [], count: 0 };
        results.forEach(function (result) {
            var score = Number(result.score);
            if (!Number.isFinite(score)) return;
            var label = String(result.theme || result.theme_name || result.category || '').trim();
            if (/^all$/i.test(label)) {
                groups.all.scores.push(score);
                groups.all.count += 1;
                return;
            }
            // Les résultats Supabase peuvent porter « Thème 1 », « Module 1 » ou « 1. ... ».
            var numberMatch = label.match(/^\s*(?:(?:th[eè]me|theme|module)\s*)?([1-6])\b/i);
            var explicitNumber = Number(result.theme_number || result.module_number || result.theme_id || result.module_id);
            var themeNumber = numberMatch ? Number(numberMatch[1]) :
                (Number.isInteger(explicitNumber) && explicitNumber >= 1 && explicitNumber <= 6 ? explicitNumber : null);
            if (!themeNumber) return;
            var key = 'theme-' + themeNumber;
            // Conserver l'intitulé réel Supabase dès qu'un résultat existe pour ce thème.
            if (groups[key].count === 0 && label) groups[key].theme = label;
            groups[key].scores.push(score);
            groups[key].count += 1;
        });
        return Object.keys(groups).map(function (key) {
            var item = groups[key];
            item.average = item.scores.length
                ? item.scores.reduce(function (sum, value) { return sum + value; }, 0) / item.scores.length
                : null;
            return item;
        }).sort(function (left, right) {
            return left.number - right.number;
        });
    }
    function renderQcmCandidateDetail(target, candidate) {
        target.replaceChildren();
        var results = qcmResults(candidate).filter(function (result) {
            return result.score !== null && result.score !== undefined && result.score !== '' && Number.isFinite(Number(result.score));
        }).slice().sort(function (left, right) { return Date.parse(right.created_at || '') - Date.parse(left.created_at || ''); });
        var average = qcmAverage(candidate);
        var themes = qcmThemeSummary(results);
        var evaluatedThemes = themes.filter(function (theme) { return theme.count > 0; }).length;
        target.append(node('h3', 'og-qcm-detail-title', (candidate.candidate || {}).name || 'Candidat'));
        var summary = node('div', 'og-qcm-detail-summary');
        [['Moyenne générale', average === null ? 'Non disponible' : average.toFixed(2) + ' / 20'],
            ['QCM enregistrés', String(results.length)], ['Thèmes évalués', String(evaluatedThemes)]]
            .forEach(function (entry) {
                var item = node('article', 'og-qcm-summary-item');
                item.append(node('span', '', entry[0]), node('strong', '', entry[1]));
                summary.append(item);
            });
        target.append(summary, node('h4', 'og-qcm-section-title', 'Histogramme des notes par thème'));
        var chart = node('div', 'og-qcm-theme-chart');
        themes.forEach(function (theme) {
            var row = node('article', 'og-qcm-theme-row');
            var heading = node('div', 'og-qcm-theme-heading');
            heading.append(node('strong', '', theme.theme));
            var score = node('span', 'og-qcm-theme-score', theme.average === null ? 'Aucune note' : theme.average.toFixed(2) + ' / 20');
            var track = node('div', 'og-qcm-bar-track');
            track.setAttribute('role', 'img');
            track.setAttribute('aria-label', theme.theme + ' : ' +
                (theme.average === null ? 'aucune note enregistrée' : theme.average.toFixed(2) + ' sur 20'));
            var bar = node('span', 'og-qcm-bar');
            bar.style.width = theme.average === null ? '0%' : Math.max(0, Math.min(100, theme.average / 20 * 100)) + '%';
            track.append(bar);
            row.append(heading, track, score, node('small', 'og-qcm-theme-meta',
                theme.count + ' QCM enregistré(s)'));
            chart.append(row);
        });
        target.append(chart);
        var historySection = node('section', 'og-qcm-history-section');
        var historyToggle = node('button', 'og-qcm-history-toggle', 'Historique complet des résultats enregistrés');
        historyToggle.type = 'button';
        historyToggle.setAttribute('aria-expanded', 'false');
        var historyContent = node('div', 'og-qcm-history-content');
        historyContent.hidden = true;
        var history = node('div', 'og-qcm-history');
        results.forEach(function (result) {
            var row = node('article', 'og-qcm-history-row');
            var copy = node('div', 'og-qcm-history-copy');
            copy.append(node('strong', '', result.theme || 'Thème non renseigné'));
            var date = result.created_at && Number.isFinite(Date.parse(result.created_at))
                ? new Date(result.created_at).toLocaleString('fr-FR') : 'Date non renseignée';
            copy.append(node('small', '', date));
            row.append(copy, node('strong', 'og-qcm-history-score', Number(result.score).toFixed(2) + ' / 20'));
            history.append(row);
        });
        if (!results.length) history.append(node('p', 'og-qcm-empty', 'Aucun résultat enregistré dans Supabase.'));
        historyContent.append(history);
        historyToggle.addEventListener('click', function () {
            var expanded = historyToggle.getAttribute('aria-expanded') === 'true';
            historyToggle.setAttribute('aria-expanded', String(!expanded));
            historyContent.hidden = expanded;
            historyToggle.classList.toggle('is-expanded', !expanded);
        });
        historySection.append(historyToggle, historyContent);
        target.append(historySection);
    }
        function openGuideQcmTracking() {
        // Le suivi QCM-MAJOR conserve sa présentation historique. Les vérifications couvrent aussi le nouvel emplacement des comptes.
        var qcmCandidates = dashboardMode === 'admin' ? candidates.filter(function (candidate) { return !isOgCandidate(candidate); }) : candidates;
        var dialog = node('dialog', 'og-qcm-tracking-dialog');
        var panel = node('section', 'og-qcm-tracking-panel');
        var header = node('header', 'og-qcm-tracking-header');
        var heading = node('div');
        heading.append(node('p', 'og-dashboard-kicker', dashboardMode === 'admin' ? 'ESPACE ADMINISTRATEUR / SUIVI GLOBAL' : 'ESPACE OFFICIER GUIDE / COHORTE'));
        if (dashboardMode === 'admin') heading.append(node('h2', '', 'Comptes candidats'));
        heading.append(node('h2', '', 'Suivi QCM-MAJOR'));
        heading.append(node('p', 'og-dashboard-muted', qcmCandidates.length + ' candidat(s) dans ' + dashboardScope()));
        var closeButton = node('button', 'og-dashboard-close', 'Fermer');
        closeButton.type = 'button';
        closeButton.addEventListener('click', function () { dialog.close(); dialog.remove(); });
        header.append(heading, closeButton);
        panel.append(header);
        var layout = node('div', 'og-qcm-tracking-layout');
        var list = node('nav', 'og-qcm-candidate-list');
        list.setAttribute('aria-label', dashboardMode === 'admin' ? 'Tous les candidats' : 'Candidats de ma cohorte');
        var detail = node('section', 'og-qcm-candidate-detail');
        if (dashboardMode === 'admin') detail.classList.add('is-admin');
        detail.setAttribute('aria-live', 'polite');
        var detailContent = node('div', 'og-qcm-candidate-content');
        detail.append(detailContent);
        detail.addEventListener('og-admin-remove-candidate-cache', function (event) {
            if (dashboardMode !== 'admin' || !event.detail || !event.detail.id) return;
            var removedId = String(event.detail.id);
            function removeMatching(items) {
                if (!Array.isArray(items)) return;
                for (var index = items.length - 1; index >= 0; index--) {
                    if (String((items[index].candidate || {}).id || '') === removedId) items.splice(index, 1);
                }
            }
            var removedIndex = adminOgCandidates.findIndex(function (item) {
                return String((item.candidate || {}).id || '') === removedId;
            });
            removeMatching(adminOgCandidates);
            removeMatching(adminAllQcmCandidates);
            removeMatching(qcmCandidates);
            adminArchiveQcmGroups.forEach(function (group) { removeMatching(group.candidates); });
            removeMatching(adminUnassignedYearQcmCandidates);
            list.querySelectorAll('[data-admin-candidate-id]').forEach(function (button) {
                if (button.getAttribute('data-admin-candidate-id') === removedId) button.remove();
            });
            if (adminOgIndex >= adminOgCandidates.length) adminOgIndex = Math.max(0, adminOgCandidates.length - 1);
            renderAdminOgNavigator();
            if (adminOgCandidates.length) selectQcmCandidate(adminOgCandidates[adminOgIndex]);
            else if (removedIndex >= 0) detailContent.replaceChildren(node('p', 'og-qcm-empty', 'Aucun candidat QCM-MAJOR disponible.'));
            if (typeof load === 'function') load();
        });
        detailContent.append(node('p', 'og-qcm-empty', 'Sélectionnez le nom d’un candidat pour afficher ses notes par thème et son historique.'));
        var ogDetails = null;
        var ogList = null;
        if (dashboardMode === 'admin') {
            ogDetails = node('details', 'og-dashboard-candidate-group og-dashboard-admin-og-group');
            ogDetails.open = !window.matchMedia || window.matchMedia('(min-width: 901px)').matches;
            var ogSummary = node('summary', 'og-dashboard-candidate-group-heading',
                'CANDIDATS 2027 — ' + qcmCandidates.filter(function (candidate) {
                    return Number(candidate.candidate && candidate.candidate.annee) === 2027;
                }).length + ' candidat(s)');
            ogDetails.append(ogSummary);
            ogList = node('div', 'og-dashboard-candidate-group-items');
            ogDetails.append(ogList);
            list.append(ogDetails);
        }
        var firstVisibleQcmButton = null;
        var adminAllQcmCandidates = dashboardMode === 'admin' ? qcmCandidates.slice() : [];
        var adminOgCandidates = dashboardMode === 'admin'
            ? qcmCandidates.filter(function (candidate) { return Number(candidate.candidate && candidate.candidate.annee) === 2027; })
            : [];
        var adminArchiveQcmYears = dashboardMode === 'admin'
            ? Array.from(new Set(qcmCandidates.map(function (candidate) {
                var year = Number(candidate.candidate && candidate.candidate.annee);
                return Number.isInteger(year) && year >= 2000 && year < 2027 ? year : null;
            }).filter(function (year) { return year !== null; }))).sort(function (a, b) { return b - a; })
            : [];
        var adminArchiveQcmGroups = adminArchiveQcmYears.map(function (year) {
            return { year: year, candidates: qcmCandidates.filter(function (candidate) {
                return Number(candidate.candidate && candidate.candidate.annee) === year;
            }) };
        });
        var adminUnassignedYearQcmCandidates = dashboardMode === 'admin'
            ? qcmCandidates.filter(function (candidate) {
                var year = Number(candidate.candidate && candidate.candidate.annee);
                return !Number.isInteger(year) || year < 2000 || year > 2100;
            })
            : [];
        var adminOgIndex = 0;
        var adminOgNavigator = null;

        function selectQcmCandidate(candidate, selectedButton) {
            list.querySelectorAll('.og-qcm-candidate-button').forEach(function (item) {
                item.classList.remove('is-selected');
                item.setAttribute('aria-pressed', 'false');
            });
            if (selectedButton) {
                selectedButton.classList.add('is-selected');
                selectedButton.setAttribute('aria-pressed', 'true');
            }
            var selectedId = String((candidate.candidate || {}).id || '');
            list.querySelectorAll('.og-qcm-candidate-button').forEach(function (item) {
                var selected = selectedButton ? item === selectedButton :
                    !!selectedId && item.getAttribute('data-admin-candidate-id') === selectedId;
                item.classList.toggle('is-selected', selected);
                item.setAttribute('aria-pressed', String(selected));
            });
            renderQcmCandidateDetail(detailContent, candidate);
        }

        function renderAdminOgNavigator() {
            if (!adminOgNavigator) return;
            adminOgNavigator.replaceChildren();
            if (!adminOgCandidates.length) {
                adminOgNavigator.append(node('p', 'og-qcm-empty', 'Aucun candidat QCM-MAJOR disponible.'));
                return;
            }
            var candidate = adminOgCandidates[adminOgIndex];
            var average = qcmAverage(candidate);
            var results = qcmResults(candidate);
            var controls = node('div', 'og-qcm-og-navigation');
            var previous = node('button', 'og-qcm-og-arrow', '‹');
            previous.type = 'button';
            previous.setAttribute('aria-label', 'Candidat précédent');
            previous.disabled = adminOgIndex === 0;
            previous.addEventListener('click', function () {
                if (adminOgIndex <= 0) return;
                adminOgIndex -= 1;
                renderAdminOgNavigator();
                selectQcmCandidate(adminOgCandidates[adminOgIndex]);
            });
            var identity = node('div', 'og-qcm-og-identity');
            identity.append(
                node('strong', '', candidateName(candidate)),
                node('span', '', (average === null ? 'Aucune note' : average.toFixed(2) + ' / 20') +
                    ' · ' + results.length + ' résultat(s)'),
                node('small', '', 'Candidat ' + (adminOgIndex + 1) + ' / ' + adminOgCandidates.length)
            );
            var next = node('button', 'og-qcm-og-arrow', '›');
            next.type = 'button';
            next.setAttribute('aria-label', 'Candidat suivant');
            next.disabled = adminOgIndex >= adminOgCandidates.length - 1;
            next.addEventListener('click', function () {
                if (adminOgIndex >= adminOgCandidates.length - 1) return;
                adminOgIndex += 1;
                renderAdminOgNavigator();
                selectQcmCandidate(adminOgCandidates[adminOgIndex]);
            });
            controls.append(previous, identity, next);
            adminOgNavigator.append(controls);
        }

        function activateAdminQcmGroup(items, index) {
            adminOgCandidates = items;
            adminOgIndex = Math.max(0, Math.min(index, items.length - 1));
            renderAdminOgNavigator();
            if (items.length) selectQcmCandidate(items[adminOgIndex]);
        }

        function appendAdminQcmCandidateButtons(items, itemsList) {
            items.forEach(function (candidate, index) {
                var identity = candidate.candidate || {};
                var average = qcmAverage(candidate);
                var resultCount = qcmResults(candidate).length;
                var button = node('button', 'og-qcm-candidate-button');
                button.type = 'button';
                button.setAttribute('data-admin-candidate-id', String(identity.id || ''));
                button.setAttribute('aria-pressed', 'false');
                button.append(node('strong', '', candidateName(candidate)));
                button.append(node('span', '', (average === null ? 'Aucune note' : average.toFixed(2) + ' / 20') +
                    ' · ' + resultCount + ' résultat(s)'));
                button.addEventListener('click', function () {
                    activateAdminQcmGroup(items, index);
                });
                itemsList.append(button);
            });
        }

        function appendAdminQcmYearGroup(title, items, ariaLabel) {
            var section = node('details', 'og-dashboard-candidate-group og-dashboard-admin-archive');
            section.append(node('summary', 'og-dashboard-candidate-group-heading', title + ' — ' + items.length + ' candidat(s)'));
            var itemsList = node('nav', 'og-qcm-candidate-list');
            itemsList.setAttribute('aria-label', ariaLabel);
            if (!items.length) itemsList.append(node('p', 'og-qcm-empty', 'Aucun candidat dans cette catégorie.'));
            appendAdminQcmCandidateButtons(items, itemsList);
            section.append(itemsList);
            list.append(section);
        }

        candidates.forEach(function (candidate) {
            if (dashboardMode === 'admin' || isOgCandidate(candidate)) return;
            var average = qcmAverage(candidate);
            var results = qcmResults(candidate);
            var button = node('button', 'og-qcm-candidate-button');
            button.type = 'button';
            button.append(node('strong', '', candidateName(candidate)));
            appendCandidateCvBadge(button, candidate);
            button.append(node('span', '', (average === null ? 'Aucune note' : average.toFixed(2) + ' / 20') + ' · ' + results.length + ' résultat(s)'));
            if (!firstVisibleQcmButton) firstVisibleQcmButton = button;
            button.setAttribute('aria-pressed', 'false');
            button.addEventListener('click', function () {
                selectQcmCandidate(candidate, button);
            });
            list.append(button);
        });

        if (dashboardMode === 'admin' && ogList) {
            adminOgNavigator = node('div', 'og-qcm-og-navigator');
            detail.prepend(adminOgNavigator);
            renderAdminOgNavigator();
            appendAdminQcmCandidateButtons(adminOgCandidates, ogList);
            if (adminOgCandidates.length) selectQcmCandidate(adminOgCandidates[0]);
            adminArchiveQcmGroups.forEach(function (group) {
                appendAdminQcmYearGroup('CANDIDATS ' + group.year, group.candidates,
                    'Candidats QCM-MAJOR de ' + group.year);
            });
            if (adminUnassignedYearQcmCandidates.length) {
                appendAdminQcmYearGroup('ANNÉE DE SESSION À RENSEIGNER', adminUnassignedYearQcmCandidates,
                    'Candidats QCM-MAJOR dont l’année de session est à renseigner');
            }
        }
        if (dashboardMode !== 'admin' || !adminOgCandidates.length) {
            if (firstVisibleQcmButton) firstVisibleQcmButton.click();
        }
        if (!qcmCandidates.length) list.append(node('p', 'og-qcm-empty', 'Aucun candidat QCM-MAJOR disponible.'));
        if (dashboardMode === 'admin' && !adminOgCandidates.length && (adminArchiveQcmGroups.length || adminUnassignedYearQcmCandidates.length)) {
            detailContent.replaceChildren(node('p', 'og-qcm-empty', 'Sélectionnez un candidat d’une promotion archivée ou renseignez son année de session pour afficher ses résultats.'));
        }
        if (dashboardMode === 'admin' && !firstVisibleQcmButton && adminOgCandidates.length) {
            selectQcmCandidate(adminOgCandidates[0]);
        }
        layout.append(list, detail);
        panel.append(layout);
        dialog.append(panel);
        dialog.addEventListener('click', function (event) {
            if (event.target === dialog) { dialog.close(); dialog.remove(); }
        });
        document.body.append(dialog);
        dialog.showModal();
    }
    async function loadCandidateCvAiReview(candidateId, cvUploadedAt) {
        var rows = await api('doctrine_candidate_cv_reviews?select=candidate_id,cv_uploaded_at,report,generated_at&candidate_id=eq.' +
            encodeURIComponent(candidateId) + '&limit=1');
        if (!Array.isArray(rows) || !rows.length) return { current: false, previous: false };
        var record = rows[0];
        var sameCv = Number.isFinite(Date.parse(record.cv_uploaded_at)) &&
            Number.isFinite(Date.parse(cvUploadedAt)) &&
            Date.parse(record.cv_uploaded_at) === Date.parse(cvUploadedAt);
        if (!sameCv) return { current: false, previous: true, record: record };
        return {
            current: true,
            previous: true,
            record: record,
            review: Object.assign({}, record.report || {}, { generatedAt: record.generated_at })
        };
    }

    async function saveCandidateCvAiReview(candidateId, cvUploadedAt, review) {
        var rows = await api('doctrine_candidate_cv_reviews?on_conflict=candidate_id', {
            method: 'POST',
            prefer: 'resolution=merge-duplicates,return=representation',
            body: { candidate_id: candidateId, cv_uploaded_at: cvUploadedAt, report: review }
        });
        if (!Array.isArray(rows) || !rows.length) {
            throw new Error('Supabase n’a pas confirmé l’enregistrement du rapport.');
        }
        return rows[0];
    }

    async function downloadCandidateCvAiReport(candidate, review, button, status) {
        var originalLabel = button.textContent;
        button.disabled = true;
        button.textContent = 'Génération du rapport…';
        status.textContent = 'Création du rapport PDF complet pour transmission au candidat…';
        status.classList.remove('is-error');
        try {
            var pdfModule = await import('./cv-ai-report-pdf.mjs');
            var pdf = await pdfModule.createCvAiReportPdf(Object.assign({}, review, {
                candidateName: candidateName(candidate),
                generatedAt: review.generatedAt || new Date().toISOString()
            }), { PDFLib: window.PDFLib });
            var url = URL.createObjectURL(pdf);
            var link = node('a');
            link.href = url;
            link.download = 'Rapport_controle_CV_' + (review.contest_type === 'ODS' ? 'ODS' : 'BM4') + '.pdf';
            link.hidden = true;
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            status.textContent = 'Rapport PDF téléchargé. Vous pouvez le transmettre au candidat.';
        } catch (error) {
            status.textContent = 'Génération du rapport PDF impossible : ' + (error.message || error);
            status.classList.add('is-error');
        } finally {
            button.disabled = false;
            button.textContent = originalLabel;
        }
    }

    function renderCandidateCvAiResult(target, review, candidate) {
        target.replaceChildren();
        target.append(node('h4', '', 'Résultat du contrôle IA — CV ' + (review.contest_type === 'ODS' ? 'ODS' : 'BM4')));
        target.append(node('p', 'og-dashboard-cv-ai-warning',
            'Proposition indicative générée par Gemini. L’Officier Guide vérifie les constats et valide toute modification avec le candidat.'));
        if (review.generatedAt && Number.isFinite(Date.parse(review.generatedAt))) {
            target.append(node('p', 'og-dashboard-cv-ai-saved-at',
                'Rapport enregistré le ' + new Date(review.generatedAt).toLocaleString('fr-FR')));
        }
        var reportActions = node('div', 'og-dashboard-ai-actions');
        var downloadReport = node('button', 'og-dashboard-ai-action is-primary', 'Télécharger le rapport complet pour le candidat (PDF)');
        downloadReport.type = 'button';
        var reportStatus = node('p', 'og-dashboard-cv-ai-status');
        reportStatus.setAttribute('role', 'status');
        reportStatus.setAttribute('aria-live', 'polite');
        downloadReport.addEventListener('click', function () {
            downloadCandidateCvAiReport(candidate, review, downloadReport, reportStatus);
        });
        reportActions.append(downloadReport);
        if (review.readable) {
            var downloadProposal = node('button', 'og-dashboard-ai-action', '2. Proposition de correction — lancer le prompt 3');
            downloadProposal.type = 'button';
            downloadProposal.addEventListener('click', async function () {
                var original = downloadProposal.textContent;
                downloadProposal.disabled = true;
                downloadProposal.textContent = 'Réécriture IA du CV en cours…';
                reportStatus.textContent = 'Le prompt 3 analyse le CV original et le rapport d’audit pour produire une nouvelle version…';
                reportStatus.classList.remove('is-error');
                try {
                    var identity = candidate && candidate.candidate || {};
                    var rewritten = await functionsApi('/functions/v1/correct-fiche-ai', {
                        body: {
                            document_type: 'candidate_cv',
                            candidate_id: String(identity.id || ''),
                            contest_type: review.contest_type === 'ODS' ? 'ODS' : 'BM4',
                            task: 'cv_rewrite',
                            audit: review
                        }
                    });
                    if (!rewritten || rewritten.task !== 'cv_rewrite' || !rewritten.readable || !rewritten.proposed_cv_text) {
                        throw new Error(rewritten && rewritten.limitations || 'Le prompt 3 n’a pas produit de CV exploitable.');
                    }
                    var pdfModule = await import('./cv-ai-report-pdf.mjs');
                    var proposal = Object.assign({}, rewritten, { contest_type: review.contest_type });
                    var blob = await pdfModule.createCvProposalPdf(proposal, { PDFLib: window.PDFLib });
                    var url = URL.createObjectURL(blob);
                    var link = node('a');
                    link.href = url;
                    link.download = 'Proposition_CV_' + (review.contest_type === 'ODS' ? 'ODS' : 'BM4') + '.pdf';
                    link.hidden = true;
                    document.body.append(link);
                    link.click();
                    link.remove();
                    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
                    reportStatus.textContent = 'Réécriture IA terminée : PDF téléchargé. ' +
                        (Array.isArray(rewritten.missing_data_questions) ? rewritten.missing_data_questions.join(' | ') : '') +
                        ' Validation humaine obligatoire avant transmission.';
                } catch (error) {
                    reportStatus.textContent = 'Réécriture IA ou génération du PDF impossible : ' + (error.message || error);
                    reportStatus.classList.add('is-error');
                } finally {
                    downloadProposal.disabled = false;
                    downloadProposal.textContent = original;
                }
            });
            reportActions.append(downloadProposal);
        }
        target.append(reportActions, reportStatus);
        function appendChecks(title, checks) {
            if (!Array.isArray(checks) || !checks.length) return;
            target.append(node('h5', '', title));
            checks.forEach(function (check) {
                var labels = {
                    valide: '✅ Validé',
                    a_ameliorer: '⚠️ À améliorer',
                    critique: '❌ Critique',
                    non_verifiable: '⚠️ Non vérifiable'
                };
                var item = node('article', 'og-dashboard-cv-ai-item');
                item.append(node('strong', '', (labels[check.status] || 'À vérifier') + ' — ' + check.item));
                item.append(node('p', '', check.observation));
                target.append(item);
            });
        }
        appendChecks('Contrôles formels', review.formal_checks);
        appendChecks('Impact visuel — lecture en 3 secondes', review.visual_checks);
        if (Array.isArray(review.proof_levels) && review.proof_levels.length) {
            target.append(node('h5', '', 'Échelle de la preuve'));
            review.proof_levels.forEach(function (entry) {
                var item = node('article', 'og-dashboard-cv-ai-item');
                item.append(node('strong', '', 'Niveau ' + entry.level + ' — ' +
                    (entry.level === 1 ? 'Affirmer' : entry.level === 2 ? 'Prouver' : 'Quantifier')));
                item.append(node('p', '', entry.claim + '\nÉlément du CV : ' + entry.evidence +
                    '\nPiste : ' + entry.suggestion));
                target.append(item);
            });
        }
        [
            ['Expériences à transformer', review.linear_experiences],
            ['Savoir-être et engagements', review.soft_skills],
            ['Actions prioritaires', review.priority_actions],
            ['Questions pour compléter les données', review.missing_data_questions]
        ].forEach(function (section) {
            if (!Array.isArray(section[1]) || !section[1].length) return;
            target.append(node('h5', '', section[0]));
            var list = node('ul', 'og-dashboard-cv-ai-list');
            section[1].forEach(function (entry) { list.append(node('li', '', entry)); });
            target.append(list);
        });
        if (review.readable && review.proposed_cv_text) {
            target.append(node('h5', '', 'Proposition de CV à vérifier et mettre en page'));
            target.append(node('pre', 'og-dashboard-cv-ai-proposal', review.proposed_cv_text));
        } else {
            target.append(node('p', '', review.limitations || 'Le CV n’est pas suffisamment lisible pour proposer une réécriture.'));
        }
        if (review.overall_comment) target.append(node('p', '', review.overall_comment));
        if (review.limitations) target.append(node('p', 'og-dashboard-cv-ai-limitations', 'Limites : ' + review.limitations));
        if (Array.isArray(review.reference_sources)) {
            target.append(node('h5', '', 'Rapports du jury transmis à Gemini'));
            var references = node('ul', 'og-dashboard-cv-ai-list');
            review.reference_sources.forEach(function (reference) {
                if (reference && reference.name) references.append(node('li', '',
                    (reference.category ? reference.category + ' — ' : '') + reference.name));
            });
            target.append(references);
        }
    }

    // Présentation structurée du diagnostic qualitatif ODS : aucune donnée JSON brute à l'écran.
    function renderOdsDiagnostic(data) {
        var panel = node('section', 'og-ods-diagnostic-report');
        function addText(parent, tag, className, value) {
            if (value === undefined || value === null || value === '') return null;
            var el = node(tag, className || '', String(value));
            parent.append(el);
            return el;
        }
        function addList(parent, title, values, className) {
            if (!Array.isArray(values) || !values.length) return;
            var section = node('section', 'og-ods-report-section ' + (className || ''));
            addText(section, 'h4', '', title);
            var list = node('ul', 'og-ods-report-list');
            values.forEach(function (value) {
                var text = typeof value === 'string' ? value :
                    value && (value.observation || value.finding || value.requirement || value.source || value.dimension || '');
                if (!text) return;
                var li = node('li', '');
                if (value && typeof value === 'object') {
                    if (value.status) {
                        var status = String(value.status);
                        li.append(node('span', 'og-ods-report-status ' +
                            (status === 'conforme' || status === 'corrobore' ? 'is-ok' : 'is-watch'), status.replace(/_/g, ' ')));
                    } else if (value.reliability) {
                        li.append(node('span', 'og-ods-report-status ' +
                            (value.reliability === 'corrobore' ? 'is-ok' : 'is-watch'), value.reliability.replace(/_/g, ' ')));
                    }
                    var copy = node('div', 'og-ods-report-item-copy');
                    if (value.dimension) addText(copy, 'strong', '', value.dimension);
                    if (value.source) addText(copy, 'strong', '', value.source);
                    if (value.requirement) addText(copy, 'strong', '', value.requirement);
                    if (value.observation) addText(copy, 'p', '', value.observation);
                    if (value.finding) addText(copy, 'p', '', value.finding);
                    if (value.evidence) addText(copy, 'p', 'og-ods-report-evidence', 'Élément relevé : ' + value.evidence);
                    if (value.recommendation) addText(copy, 'p', 'og-ods-report-recommendation', 'À travailler : ' + value.recommendation);
                    li.append(copy);
                } else addText(li, 'span', '', text);
                list.append(li);
            });
            if (list.children.length) { section.append(list); parent.append(section); }
        }
        var top = node('div', 'og-ods-report-top');
        top.append(node('span', 'og-ods-report-eyebrow', 'DIAGNOSTIC QUALITATIF · ODS'));
        top.append(node('span', 'og-ods-report-confidence', 'Confiance : ' + (data.confidence || 'non précisée')));
        top.append(node('span', 'og-ods-report-readability ' + (data.readable ? 'is-ok' : 'is-watch'),
            data.readable ? 'Document exploitable' : 'Lisibilité à vérifier'));
        panel.append(top);
        addText(panel, 'h3', 'og-ods-report-title', 'Appréciation générale');
        addText(panel, 'p', 'og-ods-report-summary', data.overall_diagnostic);
        if (data.main_idea || data.problem_statement) {
            var synthesis = node('div', 'og-ods-report-synthesis');
            if (data.problem_statement) {
                addText(synthesis, 'span', 'og-ods-report-label', 'Problématique');
                addText(synthesis, 'p', 'og-ods-report-question', data.problem_statement);
            }
            if (data.main_idea) {
                addText(synthesis, 'span', 'og-ods-report-label', 'Idée maîtresse');
                addText(synthesis, 'p', 'og-ods-report-main-idea', data.main_idea);
            }
            panel.append(synthesis);
        }
        if (data.type_document === 'question_associee') {
            var sourceWarning = node('section', 'og-ods-report-source-warning');
            sourceWarning.append(node('strong', '', 'Vérification du dossier source impossible'));
            addText(sourceWarning, 'p', '', data.source_dossier_available
                ? 'Le dossier source est disponible.'
                : 'Aucun dossier source propre au sujet n’a été identifié ou joint.');
            addText(sourceWarning, 'p', '', data.exact_prompt_provided
                ? 'La consigne exacte a été fournie.'
                : 'La consigne exacte n’a pas été renseignée dans le dépôt.');
            addText(sourceWarning, 'p', 'og-ods-report-warning-consequence',
                'Le diagnostic porte donc sur la structure et la méthode de la copie. Les faits, exemples et réponses au sujet ne peuvent pas être vérifiés par rapport au dossier.');
            panel.append(sourceWarning);
            if (data.thesis_antithesis) {
                var debate = node('section', 'og-ods-report-debate');
                addText(debate, 'h4', '', 'Articulation thèse / antithèse');
                addText(debate, 'p', '', data.thesis_antithesis);
                panel.append(debate);
            }
            var ideas = node('div', 'og-ods-report-ideas');
            addList(ideas, 'Idées directrices', data.ideas_directrices, 'is-ideas-directrices');
            addList(ideas, 'Idées secondaires', data.idees_secondaires, 'is-ideas-secondary');
            if (ideas.children.length) panel.append(ideas);
            if (data.critical_thinking || data.examples_analysis) {
                var reasoning = node('div', 'og-ods-report-reasoning');
                if (data.critical_thinking) {
                    addText(reasoning, 'h4', '', 'Esprit critique');
                    addText(reasoning, 'p', '', data.critical_thinking);
                }
                if (data.examples_analysis) {
                    addText(reasoning, 'h4', '', 'Analyse des exemples');
                    addText(reasoning, 'p', '', data.examples_analysis);
                }
                panel.append(reasoning);
            }
        } else if (data.type_document === 'cv') {
            if (Array.isArray(data.six_pillars) && data.six_pillars.length) {
                var pillars = node('section', 'og-ods-report-pillar-area');
                addText(pillars, 'h4', '', 'Analyse des six piliers du parcours');
                var pillarGrid = node('div', 'og-ods-report-pillar-grid');
                data.six_pillars.forEach(function (pillar, index) {
                    var card = node('article', 'og-ods-report-pillar-card');
                    var level = String(pillar.proof_level || 'non précisé').replace(/_/g, ' ');
                    addText(card, 'span', 'og-ods-report-pillar-index', 'PILIER ' + (index + 1));
                    addText(card, 'h5', '', pillar.pillar || 'Pilier');
                    addText(card, 'span', 'og-ods-report-status ' +
                        (level === 'fort' ? 'is-ok' : level === 'partiel' ? 'is-watch' : ''), 'Niveau de preuve : ' + level);
                    addText(card, 'p', 'og-ods-report-evidence', pillar.evidence ? 'Éléments relevés : ' + pillar.evidence : '');
                    addText(card, 'p', 'og-ods-report-recommendation', pillar.recommendation ? 'Recommandation : ' + pillar.recommendation : '');
                    pillarGrid.append(card);
                });
                pillars.append(pillarGrid);
                panel.append(pillars);
            }
            if (data.career_coherence) {
                var career = node('section', 'og-ods-report-reasoning');
                addText(career, 'h4', '', 'Cohérence et progression du parcours');
                addText(career, 'p', '', data.career_coherence);
                panel.append(career);
            }
            if (Array.isArray(data.anonymity_alerts) && data.anonymity_alerts.length) {
                addList(panel, 'Identité, coordonnées et photographie — contrôles', data.anonymity_alerts.map(function (alert) {
                    return {
                        dimension: alert.nature || 'Alerte anonymat',
                        status: alert.severity || 'a_verifier',
                        observation: alert.emplacement ? 'Emplacement : ' + alert.emplacement : ''
                    };
                }), 'is-vigilance');
            }
            if (Array.isArray(data.questions_to_candidate) && data.questions_to_candidate.length) {
                addList(panel, 'Questions à poser au candidat', data.questions_to_candidate);
            }
            if (data.proposed_cv_text) {
                var cvDetails = node('details', 'og-ods-report-details og-ods-report-proposed-cv');
                cvDetails.append(node('summary', '', 'Proposition de CV restructuré'));
                var cvBody = node('div', 'og-ods-report-details-body');
                addText(cvBody, 'p', 'og-ods-report-cv-text', data.proposed_cv_text);
                var copyCv = node('button', 'og-ods-report-copy-cv', 'Copier la proposition de CV');
                copyCv.type = 'button';
                copyCv.addEventListener('click', function () {
                    var text = data.proposed_cv_text;
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(text).then(function () {
                            copyCv.textContent = 'CV copié';
                        }).catch(function () { copyCv.textContent = 'Copie indisponible'; });
                    } else {
                        var field = document.createElement('textarea');
                        field.value = text;
                        field.setAttribute('readonly', 'readonly');
                        field.style.position = 'absolute';
                        field.style.left = '-9999px';
                        document.body.append(field);
                        field.select();
                        try { document.execCommand('copy'); copyCv.textContent = 'CV copié'; }
                        catch (_) { copyCv.textContent = 'Copie indisponible'; }
                        field.remove();
                    }
                });
                cvBody.append(copyCv);
                cvDetails.append(cvBody);
                panel.append(cvDetails);
            }
        } else if (data.type_document === 'synthese') {
            if (data.source_dossier_available === false || data.exact_prompt_provided === false) {
                var synthWarning = node('section', 'og-ods-report-source-warning');
                addText(synthWarning, 'strong', '', 'Vérification du sujet et des sources à compléter');
                if (data.source_dossier_available === false) addText(synthWarning, 'p', '', 'Le dossier documentaire propre au sujet est absent : les faits et références ne peuvent pas être contrôlés.');
                if (data.exact_prompt_provided === false) addText(synthWarning, 'p', '', 'La consigne exacte du sujet n’a pas été fournie.');
                panel.append(synthWarning);
            }
            if (data.document_hierarchy) {
                var hierarchy = node('section', 'og-ods-report-reasoning');
                addText(hierarchy, 'h4', '', 'Hiérarchie et exploitation des pièces');
                addText(hierarchy, 'p', '', data.document_hierarchy);
                panel.append(hierarchy);
            }
            if (data.plan_analysis) {
                var plan = node('section', 'og-ods-report-reasoning');
                addText(plan, 'h4', '', 'Analyse du plan');
                addText(plan, 'p', '', data.plan_analysis);
                panel.append(plan);
            }
        }
        var columns = node('div', 'og-ods-report-columns');
        addList(columns, 'Points forts', data.strengths, 'is-strengths');
        addList(columns, 'Actions prioritaires', data.priority_actions, 'is-priorities');
        addList(columns, 'Points de vigilance', data.vigilance_points, 'is-vigilance');
        if (columns.children.length) panel.append(columns);
        addList(panel, 'Respect de la méthodologie', data.methodology_alignment, 'is-methodology');
        addList(panel, 'Vérification des pièces du dossier', data.source_checks, 'is-sources');
        if (data.plan_analysis || data.document_hierarchy || data.argumentation_analysis ||
            data.writing_quality || data.neutrality_and_fidelity || data.structure_analysis) {
            var analysis = node('details', 'og-ods-report-details');
            analysis.append(node('summary', '', 'Analyse détaillée de la copie'));
            var body = node('div', 'og-ods-report-details-body');
            [
                ['Analyse du plan', data.plan_analysis],
                ['Hiérarchisation des documents', data.document_hierarchy],
                ['Argumentation', data.argumentation_analysis],
                ['Qualité rédactionnelle', data.writing_quality],
                ['Neutralité et fidélité au dossier', data.neutrality_and_fidelity]
            ].forEach(function (entry) {
                if (entry[1]) {
                    addText(body, 'h5', '', entry[0]);
                    addText(body, 'p', '', entry[1]);
                }
            });
            if (Array.isArray(data.structure_analysis)) addList(body, 'Structure et organisation', data.structure_analysis);
            analysis.append(body);
            panel.append(analysis);
        }
        var metadata = node('details', 'og-ods-report-details');
        metadata.append(node('summary', '', 'Références et limites du diagnostic'));
        var metaBody = node('div', 'og-ods-report-details-body');
        addList(metaBody, 'Références consultées', data.references);
        if (data.exercise_folder) addText(metaBody, 'p', '', 'Dossier d’exercice : ' + data.exercise_folder);
        if (data.limitations) addText(metaBody, 'p', 'og-ods-report-limitation', data.limitations);
        if (Array.isArray(data.excluded_reference_categories) && data.excluded_reference_categories.length) {
            addText(metaBody, 'p', '', 'Références volontairement exclues : ' + data.excluded_reference_categories.join(', '));
        }
        if (data.generated_at && Number.isFinite(Date.parse(data.generated_at))) {
            addText(metaBody, 'p', 'og-ods-report-generated', 'Diagnostic généré le ' + new Date(data.generated_at).toLocaleString('fr-FR'));
        }
        metadata.append(metaBody);
        panel.append(metadata);
        return panel;
    }

    // Fiche individuelle : données issues des sources DOCTRINE, sans dupliquer les statistiques QCM.
    // Les indicateurs de la fiche sont calculés à partir des événements et dépôts réellement chargés.
    async function renderOdsWorkHistory(target, candidateId) {
        target.append(node('p', 'og-dashboard-muted', 'Chargement des versions déposées…'));
        try {
            var rows = await api('doctrine_submissions?select=id,type_document,version_number,original_filename,file_path,dossier_ref,created_at,evaluation_status,ai_diagnostic,og_review,og_validated_at,og_validated_by' +
                '&user_id=eq.' + encodeURIComponent(candidateId) +
                '&concours=eq.ODS&type_document=in.(cv,synthese,question_associee)&order=created_at.desc&limit=200');
            target.replaceChildren();
            var labels = { cv: 'CV ODS', synthese: 'Note de synthèse', question_associee: 'Question associée' };
            if (!Array.isArray(rows) || !rows.length) {
                target.append(node('p', 'og-qcm-empty', 'Aucun CV, note de synthèse ou question associée versionné.'));
                return;
            }
            rows.forEach(function (record) {
                var item = node('article', 'og-ods-work-version');
                item.dataset.status = record.evaluation_status || 'deposee';
                var heading = node('div', 'og-ods-work-version-heading');
                var date = record.created_at && Number.isFinite(Date.parse(record.created_at))
                    ? new Date(record.created_at).toLocaleString('fr-FR') : 'Date non renseignée';
                var statusLabels = {
                    a_evaluer: 'À évaluer',
                    diagnostic_ia_termine: 'Diagnostic IA effectué',
                    a_revoir_og: 'À revoir par l’Officier Guide',
                    valide_og: 'Validée par l’Officier Guide'
                };
                heading.append(
                    node('strong', '', (labels[record.type_document] || record.type_document) + ' — V' + record.version_number + (record.dossier_ref ? ' · ' + record.dossier_ref : '')),
                    node('span', 'og-ods-work-version-meta', date + ' · ' + (statusLabels[record.evaluation_status] || 'Déposée'))
                );
                item.append(heading);
                var documentActions = node('div', 'og-dashboard-ai-actions');
                var openDocument = node('button', 'og-dashboard-ai-action', 'Consulter le document');
                openDocument.type = 'button';
                openDocument.addEventListener('click', async function () {
                    openDocument.disabled = true;
                    try {
                        if (!window.DoctrineViewer || typeof window.DoctrineViewer.openOdsSubmission !== 'function') {
                            throw new Error('Visionneuse documentaire indisponible. Rechargez la page.');
                        }
                        await window.DoctrineViewer.openOdsSubmission(
                            record.id,
                            record.original_filename || 'Document ODS V' + record.version_number,
                            '2'
                        );
                    } catch (error) {
                        window.alert('Ouverture du document impossible : ' + (error.message || error));
                    } finally {
                        openDocument.disabled = false;
                    }
                });
                documentActions.append(openDocument);
                var runDiagnostic = node('button', 'og-dashboard-ai-action is-primary',
                    record.ai_diagnostic ? 'Actualiser le diagnostic IA' : 'Lancer le diagnostic IA');
                runDiagnostic.type = 'button';
                runDiagnostic.disabled = record.evaluation_status === 'valide_og';
                runDiagnostic.addEventListener('click', async function () {
                    runDiagnostic.disabled = true;
                    runDiagnostic.textContent = 'Diagnostic en cours…';
                    try {
                        var result = await functionsApi('/functions/v1/diagnose-ods-submission', {
                            body: { submission_id: record.id }
                        });
                        if (!result || !result.success || !result.diagnostic) {
                            throw new Error('Le moteur n’a pas confirmé l’enregistrement du diagnostic.');
                        }
                        record.ai_diagnostic = result.diagnostic;
                        record.evaluation_status = 'diagnostic_ia_termine';
                        var dashboardRow = odsSubmissions.find(function (row) { return String(row.id) === String(record.id); });
                        if (dashboardRow) dashboardRow.evaluation_status = record.evaluation_status;
                        renderMetrics();
                        await renderOdsWorkHistory(target, candidateId);
                    } catch (error) {
                        runDiagnostic.disabled = false;
                        runDiagnostic.textContent = 'Réessayer le diagnostic IA';
                        window.alert('Diagnostic qualitatif ODS impossible : ' + (error.message || error));
                    }
                });
                documentActions.append(runDiagnostic);
                item.append(documentActions);
                // Le bouton reste visible sur chaque version de CV ODS, même avant le diagnostic.
                if (record.type_document === 'cv') {
                    var proposalActions = node('div', 'og-dashboard-ai-actions');
                    var canRewriteCv = !!(record.ai_diagnostic && record.ai_diagnostic.readable);
                    var downloadOdsProposal = node('button', 'og-dashboard-ai-action is-primary', 'Corriger et télécharger la proposition de CV ODS (PDF)');
                    downloadOdsProposal.type = 'button';
                    downloadOdsProposal.disabled = !canRewriteCv || record.evaluation_status === 'valide_og';
                    downloadOdsProposal.title = record.evaluation_status === 'valide_og'
                        ? 'Cette version est validée : sa réécriture est verrouillée.'
                        : canRewriteCv ? 'Réécrire le CV à partir de l’original et de son audit.' : 'Disponible après un diagnostic IA lisible.';
                    var proposalStatus = node('p', 'og-dashboard-cv-ai-status',
                        record.evaluation_status === 'valide_og'
                            ? 'Cette version est validée par l’Officier Guide : la réécriture est verrouillée.'
                            : canRewriteCv
                                ? 'Le CV original et son audit sont prêts pour la réécriture assistée.'
                                : record.ai_diagnostic
                                    ? 'Réécriture indisponible : le CV original doit être lisible pour garantir une correction fiable.'
                                    : 'Lancez d’abord le diagnostic IA de cette version ; le bouton sera activé dès que le CV sera déclaré lisible.');
                    proposalStatus.setAttribute('role', 'status');
                    proposalStatus.setAttribute('aria-live', 'polite');
                    downloadOdsProposal.addEventListener('click', async function () {
                        if (!record.ai_diagnostic || !record.ai_diagnostic.readable || record.evaluation_status === 'valide_og') return;
                        var originalLabel = downloadOdsProposal.textContent;
                        downloadOdsProposal.disabled = true;
                        downloadOdsProposal.textContent = 'Préparation de la proposition ODS…';
                        proposalStatus.textContent = 'Récupération sécurisée du CV original et préparation de la proposition modifiable…';
                        proposalStatus.classList.remove('is-error');
                        var originalUrl = null;
                        var proposalUrl = null;
                        var dialog = null;
                        try {
                            var token = await auth().jeton();
                            if (!token) throw new Error('Session Officier Guide expirée. Reconnectez-vous.');
                            var proxyUrl = auth().url.replace(/\/$/, '') +
                                '/functions/v1/ods-document-proxy?submission_id=' + encodeURIComponent(record.id);
                            var originalResponse = await fetch(proxyUrl, {
                                method: 'GET',
                                headers: { apikey: auth().key, Authorization: 'Bearer ' + token },
                                cache: 'no-store'
                            });
                            if (!originalResponse.ok) {
                                var proxyError = await originalResponse.json().catch(function () { return {}; });
                                throw new Error(proxyError.error || 'Lecture sécurisée du CV original refusée (HTTP ' + originalResponse.status + ').');
                            }
                            var originalBlob = await originalResponse.blob();
                            if (originalBlob.type !== 'application/pdf' || !originalBlob.size) {
                                throw new Error('Le document original récupéré n’est pas un PDF exploitable.');
                            }
                            originalUrl = URL.createObjectURL(originalBlob);
                            var rewritten = await functionsApi('/functions/v1/diagnose-ods-submission', {
                                body: { submission_id: record.id, task: 'cv_rewrite', audit: record.ai_diagnostic }
                            });
                            if (!rewritten || rewritten.task !== 'cv_rewrite' || !rewritten.readable || !rewritten.proposed_cv_text ||
                                !Array.isArray(rewritten.oral_pitfalls) || !rewritten.oral_pitfalls.length ||
                                !Array.isArray(rewritten.missing_data_questions) || rewritten.missing_data_questions.length !== 3) {
                                throw new Error(rewritten && rewritten.limitations || 'Le prompt 3 doit produire un CV, des points de vigilance et exactement trois questions.');
                            }
                            var pdfModule = await import('./cv-ai-report-pdf.mjs?v=20261213-ODS-CV-PREVIEW-EDIT-1');
                            var proposal = Object.assign({}, rewritten, { contest_type: 'ODS' });
                            var buildProposal = async function (text) {
                                var edited = Object.assign({}, proposal, { proposed_cv_text: text });
                                return await pdfModule.createCvProposalPdf(edited, { PDFLib: window.PDFLib });
                            };
                            var initialPdf = await buildProposal(rewritten.proposed_cv_text);
                            proposalUrl = URL.createObjectURL(initialPdf);

                            dialog = node('dialog', 'og-ods-cv-editor-dialog');
                            var heading = node('div', 'og-ods-cv-editor-heading');
                            var headingCopy = node('div');
                            headingCopy.append(node('p', 'og-dashboard-kicker', 'ACCOMPAGNEMENT ODS · CV'));
                            headingCopy.append(node('h2', '', 'Prévisualiser et modifier la proposition'));
                            headingCopy.append(node('p', 'og-dashboard-cv-ai-status',
                                'Le CV original reste intact. Modifiez le texte, actualisez l’aperçu, puis téléchargez uniquement après vérification.'));
                            var close = node('button', 'og-dashboard-review-close', 'Fermer');
                            close.type = 'button';
                            close.addEventListener('click', function () { dialog.close(); });
                            heading.append(headingCopy, close);
                            var body = node('div', 'og-ods-cv-editor-body');
                            var columns = node('div', 'og-ods-cv-editor-columns');
                            var originalPanel = node('section', 'og-ods-cv-editor-panel');
                            originalPanel.append(node('h3', '', 'CV original — lecture seule'));
                            var originalFrame = node('iframe', 'og-ods-cv-editor-frame');
                            originalFrame.title = 'Prévisualisation du CV original du candidat';
                            originalFrame.src = originalUrl;
                            originalPanel.append(originalFrame);
                            var proposalPanel = node('section', 'og-ods-cv-editor-panel');
                            proposalPanel.append(node('h3', '', 'Proposition corrigée — aperçu PDF'));
                            var proposalFrame = node('iframe', 'og-ods-cv-editor-frame');
                            proposalFrame.title = 'Prévisualisation de la proposition de CV ODS';
                            proposalFrame.src = proposalUrl;
                            proposalPanel.append(proposalFrame);
                            columns.append(originalPanel, proposalPanel);
                            var editPanel = node('section', 'og-ods-cv-editor-edit');
                            editPanel.append(node('h3', '', 'Modifier le contenu avant téléchargement'));
                            var editor = node('textarea', 'og-ods-cv-editor-text');
                            editor.value = rewritten.proposed_cv_text;
                            editor.rows = 18;
                            editor.setAttribute('aria-label', 'Texte modifiable de la proposition de CV ODS');
                            var editHint = node('p', 'og-dashboard-cv-ai-status',
                                'Les points de vigilance et les trois questions restent sur la feuille de préparation distincte. Toute modification doit rester fidèle aux faits du CV original.');
                            var actions = node('div', 'og-dashboard-ai-actions');
                            var refreshPreview = node('button', 'og-dashboard-ai-action', 'Actualiser la prévisualisation');
                            refreshPreview.type = 'button';
                            var downloadFinal = node('button', 'og-dashboard-ai-action is-primary', 'Télécharger le CV ODS corrigé (PDF)');
                            downloadFinal.type = 'button';
                            var editorStatus = node('p', 'og-dashboard-cv-ai-status');
                            editorStatus.setAttribute('role', 'status');
                            editorStatus.setAttribute('aria-live', 'polite');
                            var currentBlob = initialPdf;
                            editor.addEventListener('input', function () {
                                currentBlob = null;
                                downloadFinal.disabled = true;
                                editorStatus.textContent = 'Modifications non encore prévisualisées : actualisez l’aperçu avant de télécharger.';
                                editorStatus.classList.remove('is-error');
                            });
                            var regenerate = async function () {
                                refreshPreview.disabled = true;
                                downloadFinal.disabled = true;
                                editorStatus.textContent = 'Actualisation du PDF…';
                                try {
                                    var nextBlob = await buildProposal(editor.value);
                                    var nextUrl = URL.createObjectURL(nextBlob);
                                    proposalFrame.src = nextUrl;
                                    if (proposalUrl) URL.revokeObjectURL(proposalUrl);
                                    proposalUrl = nextUrl;
                                    currentBlob = nextBlob;
                                    editorStatus.textContent = 'Aperçu actualisé. Vérifiez le CV et la feuille de préparation orale avant téléchargement.';
                                    downloadFinal.disabled = false;
                                } catch (error) {
                                    editorStatus.textContent = 'Prévisualisation impossible : ' + (error.message || error);
                                    editorStatus.classList.add('is-error');
                                } finally {
                                    refreshPreview.disabled = false;
                                }
                            };
                            refreshPreview.addEventListener('click', regenerate);
                            downloadFinal.addEventListener('click', async function () {
                                if (!currentBlob) return;
                                downloadFinal.disabled = true;
                                try {
                                    var finalUrl = URL.createObjectURL(currentBlob);
                                    var link = node('a');
                                    link.href = finalUrl;
                                    link.download = 'Proposition_CV_ODS_V' + record.version_number + '.pdf';
                                    link.hidden = true;
                                    document.body.append(link);
                                    link.click();
                                    link.remove();
                                    window.setTimeout(function () { URL.revokeObjectURL(finalUrl); }, 1500);
                                    editorStatus.textContent = 'PDF téléchargé. Le CV original et l’historique Supabase n’ont pas été modifiés.';
                                } finally {
                                    downloadFinal.disabled = false;
                                }
                            });
                            actions.append(refreshPreview, downloadFinal);
                            editPanel.append(editor, editHint, actions, editorStatus);
                            body.append(columns, editPanel);
                            dialog.append(heading, body);
                            document.body.append(dialog);
                            dialog.addEventListener('close', function () {
                                if (originalUrl) URL.revokeObjectURL(originalUrl);
                                if (proposalUrl) URL.revokeObjectURL(proposalUrl);
                                dialog.remove();
                            }, { once: true });
                            dialog.showModal();
                            proposalStatus.textContent = 'CV original récupéré de manière sécurisée. La proposition comprend une feuille distincte de préparation orale. Comparez les deux documents, modifiez le texte et téléchargez après validation.';
                        } catch (error) {
                            if (originalUrl) URL.revokeObjectURL(originalUrl);
                            if (proposalUrl) URL.revokeObjectURL(proposalUrl);
                            proposalStatus.textContent = 'Préparation de la proposition ODS impossible : ' + (error.message || error);
                            proposalStatus.classList.add('is-error');
                        } finally {
                            downloadOdsProposal.disabled = record.evaluation_status === 'valide_og' ||
                                !(record.ai_diagnostic && record.ai_diagnostic.readable);
                            downloadOdsProposal.textContent = originalLabel;
                        }
                    });
                    proposalActions.append(downloadOdsProposal);
                    item.append(proposalActions, proposalStatus);
                }
                if (record.ai_diagnostic) {
                    var diagnostic = node('details', 'og-ods-work-diagnostic');
                    diagnostic.open = true;
                    diagnostic.append(node('summary', '', 'Diagnostic qualitatif IA — consulter le compte rendu'));
                    diagnostic.append(renderOdsDiagnostic(record.ai_diagnostic));
                    if (record.type_document === 'cv') {
                        var pdfActions = node('div', 'og-dashboard-ai-actions');
                        var downloadOdsCvPdf = node('button', 'og-dashboard-ai-action is-primary', 'Télécharger le diagnostic CV ODS (PDF)');
                        downloadOdsCvPdf.type = 'button';
                        var pdfStatus = node('p', 'og-dashboard-cv-ai-status');
                        pdfStatus.setAttribute('role', 'status');
                        pdfStatus.setAttribute('aria-live', 'polite');
                        downloadOdsCvPdf.addEventListener('click', async function () {
                            downloadOdsCvPdf.disabled = true;
                            var originalLabel = downloadOdsCvPdf.textContent;
                            downloadOdsCvPdf.textContent = 'Génération du PDF…';
                            pdfStatus.textContent = 'Préparation du compte rendu qualitatif complet…';
                            pdfStatus.classList.remove('is-error');
                            try {
                                var pdfModule = await import('./cv-ai-report-pdf.mjs');
                                var report = Object.assign({}, record.ai_diagnostic, {
                                    contest_type: 'ODS',
                                    candidateName: 'Candidat ODS',
                                    generatedAt: record.ai_diagnostic.generated_at || record.created_at || new Date().toISOString(),
                                    overall_comment: record.ai_diagnostic.overall_diagnostic || '',
                                    priority_actions: record.ai_diagnostic.priority_actions || [],
                                    soft_skills: record.ai_diagnostic.strengths || [],
                                    missing_data_questions: record.ai_diagnostic.questions_to_candidate || [],
                                    reference_sources: (record.ai_diagnostic.references || []).map(function (name) { return { category: 'Référence ODS', name: name }; })
                                });
                                var blob = await pdfModule.createCvAiReportPdf(report, { PDFLib: window.PDFLib });
                                var url = URL.createObjectURL(blob);
                                var link = node('a');
                                link.href = url;
                                link.download = 'Diagnostic_CV_ODS_V' + record.version_number + '.pdf';
                                link.hidden = true;
                                document.body.append(link);
                                link.click();
                                link.remove();
                                window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
                                pdfStatus.textContent = 'Compte rendu PDF téléchargé.';
                            } catch (error) {
                                pdfStatus.textContent = 'Génération du PDF impossible : ' + (error.message || error);
                                pdfStatus.classList.add('is-error');
                            } finally {
                                downloadOdsCvPdf.disabled = false;
                                downloadOdsCvPdf.textContent = originalLabel;
                            }
                        });
                        pdfActions.append(downloadOdsCvPdf);
                        diagnostic.append(pdfActions, pdfStatus);
                    }
                    item.append(diagnostic);
                } else {
                    item.append(node('p', 'og-dashboard-muted', 'Aucun diagnostic IA enregistré pour cette version.'));
                }
                var reviewInput = document.createElement('textarea');
                reviewInput.className = 'og-ods-work-review-input';
                reviewInput.rows = 3;
                reviewInput.maxLength = 8000;
                reviewInput.placeholder = 'Observations qualitatives de l’Officier Guide…';
                reviewInput.value = record.og_review && typeof record.og_review.observation === 'string'
                    ? record.og_review.observation : '';
                reviewInput.setAttribute('aria-label', 'Observations de l’Officier Guide pour la version V' + record.version_number);
                var actions = node('div', 'og-dashboard-ai-actions');
                var alreadyValidated = record.evaluation_status === 'valide_og';
                reviewInput.readOnly = alreadyValidated;
                var saveReview = node('button', 'og-dashboard-ai-action', 'Enregistrer les observations');
                saveReview.disabled = alreadyValidated;
                saveReview.type = 'button';
                var validate = node('button', 'og-dashboard-ai-action is-primary', 'Valider cette version');
                validate.type = 'button';
                validate.disabled = alreadyValidated;
                var feedback = node('p', 'og-dashboard-cv-ai-status');
                feedback.setAttribute('role', 'status');
                feedback.setAttribute('aria-live', 'polite');
                async function persistReview(validated) {
                    saveReview.disabled = true;
                    validate.disabled = true;
                    feedback.textContent = 'Enregistrement en cours…';
                    try {
                        await api('doctrine_submissions?id=eq.' + encodeURIComponent(record.id), {
                            method: 'PATCH',
                            body: {
                                og_review: { observation: reviewInput.value.trim() },
                                evaluation_status: validated ? 'valide_og' : 'a_revoir_og'
                            },
                            prefer: 'return=minimal'
                        });
                        record.og_review = { observation: reviewInput.value.trim() };
                        record.evaluation_status = validated ? 'valide_og' : 'a_revoir_og';
                        var dashboardRow = odsSubmissions.find(function (row) { return String(row.id) === String(record.id); });
                        if (dashboardRow) dashboardRow.evaluation_status = record.evaluation_status;
                        renderMetrics();
                        feedback.textContent = validated
                            ? 'Version validée par l’Officier Guide. La validation est horodatée.'
                            : 'Observations enregistrées. La version reste à revoir.';
                    } catch (error) {
                        feedback.textContent = 'Enregistrement impossible : ' + (error.message || error);
                        feedback.classList.add('is-error');
                    } finally {
                        saveReview.disabled = false;
                        validate.disabled = false;
                    }
                }
                saveReview.addEventListener('click', function () { persistReview(false); });
                validate.addEventListener('click', function () {
                    if (!window.confirm('Confirmer la validation qualitative de la version V' + record.version_number + ' ?')) return;
                    persistReview(true);
                });
                if (record.evaluation_status === 'valide_og') {
                    feedback.textContent = 'Version déjà validée le ' + (record.og_validated_at && Number.isFinite(Date.parse(record.og_validated_at))
                        ? new Date(record.og_validated_at).toLocaleString('fr-FR') : 'date non renseignée') + '.';
                }
                actions.append(saveReview, validate);
                item.append(reviewInput, actions, feedback);
                target.append(item);
            });
        } catch (error) {
            target.replaceChildren(node('p', 'og-qcm-empty', 'Historique ODS indisponible : ' + (error.message || error)));
        }
    }

    function renderCandidateProfileDetail(target, candidate) {
        target.replaceChildren();
        var identity = candidate.candidate || {};
        var pseudo = String(identity.pseudo || identity.name || '').trim() || 'Pseudo non renseigné';
        var doctrine = candidate.doctrine || {};
        var dossierItems = submissions(candidate);
        var validatedSubmissions = dossierItems.filter(function (submission) {
            return (Array.isArray(submission.reviews) ? submission.reviews : []).some(function (review) {
                return review.status === 'valide';
            });
        }).length;
        var lastActivity = candidateLastActivity(candidate);
        var profileHero = node('section', 'og-candidate-profile-hero');
        var identityCard = node('div', 'og-candidate-profile-identity');
        var identityCopy = node('div', 'og-candidate-profile-identity-copy');
        identityCopy.append(node('p', 'og-dashboard-kicker', 'FICHE CANDIDAT'));
        var pseudoNode = node('strong', 'og-candidate-profile-pseudo', pseudo);
        var inactivityEmail = candidate.qcmInactivityEmail || null;
        var notificationActivityTimestamp = inactivityEmail && inactivityEmail.activity_at
            ? Date.parse(inactivityEmail.activity_at) : NaN;
        var lastActivityTimestamp = lastActivity ? Date.parse(lastActivity) : NaN;
        var inactivityReminderSent = inactivityEmail && inactivityEmail.status === 'sent' &&
            !!inactivityEmail.sent_at && Number.isFinite(notificationActivityTimestamp);
        var noActivitySinceReminder = Number.isFinite(lastActivityTimestamp) &&
            lastActivityTimestamp <= notificationActivityTimestamp;
        var inactiveFor17Days = inactivityReminderSent && noActivitySinceReminder &&
            Date.now() - notificationActivityTimestamp >= 17 * 24 * 60 * 60 * 1000;
        if (dashboardMode === 'admin' && inactiveFor17Days) {
            pseudoNode.classList.add('is-inactive-17-days');
            pseudoNode.title = 'Rappel d’inactivité envoyé et aucune reprise depuis au moins 17 jours';
        }
        identityCopy.append(pseudoNode);
<<<<<<< HEAD
        var contestInfo = candidateContestInfo(identity);
        identityCopy.append(node('p', 'og-candidate-profile-contest', 'Concours / parcours : ' + contestInfo.label));
        var specialtyLine = node('p', '', 'Spécialité : ' + (identity.specialty || 'Non renseignée'));
        identityCopy.append(specialtyLine);
        var yearLine = node('p', '', 'Année de session : ' + (identity.annee || 'Non renseignée'));
=======
        var contestLine = node('p', '', 'Concours : ' + candidateContestLabel(identity));
        identityCopy.append(contestLine);
        var specialtyLine = node('p', '', 'Spécialité : ' + (identity.specialty || 'Non renseignée'));
        identityCopy.append(specialtyLine);
        var yearLabel = candidateSessionYearLabel(identity);
        var yearLine = node('p', '', yearLabel + ' : ' + (identity.annee || 'Non renseignée'));
>>>>>>> 957a18d (Fix document title detection)
        identityCopy.append(yearLine);
        if (identity.email) identityCopy.append(node('p', '', 'E-mail : ' + identity.email));
        if (dashboardMode === 'admin') {
            var candidateCodeLine = node('p', 'og-candidate-admin-code');
            candidateCodeLine.append(node('strong', '', 'Code de rattachement : '),
                node('span', '', identity.guideCode || 'Indisponible'));
            candidateCodeLine.setAttribute('aria-label', 'Code de rattachement réservé à l’administrateur');
            identityCopy.append(candidateCodeLine);
        }
        identityCard.append(identityCopy);
        if (dashboardMode === 'admin') {
            var actionsHeading = node('p', 'og-candidate-admin-actions-heading', 'GESTION DU COMPTE');
            var identityPrimaryActions = node('div', 'og-candidate-admin-actions og-candidate-admin-actions-primary');
            identityPrimaryActions.setAttribute('aria-label', 'Modification du profil');
            var identitySecondaryActions = node('div', 'og-candidate-admin-actions og-candidate-admin-actions-secondary');
            identitySecondaryActions.setAttribute('aria-label', 'Actions sur le compte');
            identityCard.append(actionsHeading, identityPrimaryActions, identitySecondaryActions);
            var specialtyButton = node('button', 'admin-edit-btn', 'Spécialité');
            specialtyButton.type = 'button';
            specialtyButton.title = 'Modifier la spécialité du candidat';
            specialtyButton.disabled = !identity.id;
            specialtyButton.addEventListener('click', function () {
                var specialties = ['INF', 'BLD', 'ART', 'GEN', 'AER', 'EMP', 'SIC', 'CYB', 'RENS', 'ADM', 'GRH', 'PBF', 'MVT', 'MAI', 'COM', 'RHL', 'EPS', 'SAN', 'FSP', 'EMIA', 'OG'];
                var candidateName = identity.pseudo || identity.name || identity.email || 'ce candidat';
                var newSpecialty = window.prompt('Choisir une nouvelle spécialité pour ' + candidateName + ':\\n\\n' +
                    specialties.join(', ') + '\\n\\nSpécialité actuelle : ' + (identity.specialty || 'Aucune'), identity.specialty || '');
                if (newSpecialty === null) return;
                newSpecialty = newSpecialty.toUpperCase().trim();
                if (!specialties.includes(newSpecialty)) {
                    window.alert('Spécialité invalide : ' + newSpecialty);
                    return;
                }
                if (!window.confirm('Modifier la spécialité de ' + candidateName + ' en ' + newSpecialty + ' ?')) return;
                specialtyButton.disabled = true;
                api('rpc/update_candidate_specialty', {
                    method: 'POST',
                    body: { p_user_id: identity.id, p_new_specialty: newSpecialty }
                }).then(function (result) {
                    if (!result) throw new Error('La modification n’a pas été confirmée.');
                    identity.specialty = newSpecialty;
                    specialtyLine.textContent = 'Spécialité : ' + newSpecialty;
                }).catch(function (error) {
                    window.alert('Modification de la spécialité impossible : ' + (error.message || 'Erreur inconnue'));
                }).finally(function () {
                    specialtyButton.disabled = false;
                });
            });
            identityPrimaryActions.append(specialtyButton);
            var yearButton = node('button', 'admin-edit-btn admin-year-btn', 'Année');
            yearButton.type = 'button';
            yearButton.title = 'Modifier l’année de session du candidat';
            yearButton.disabled = !identity.id;
            yearButton.addEventListener('click', function () {
                var candidateName = identity.pseudo || identity.name || identity.email || 'ce candidat';
<<<<<<< HEAD
                var newYearText = window.prompt('Année de session pour ' + candidateName + ' (ex. 2026 ou 2027) :',
=======
                var newYearText = window.prompt(yearLabel + ' pour ' + candidateName + ' (ex. 2026 ou 2027) :',
>>>>>>> 957a18d (Fix document title detection)
                    String(identity.annee || '2027'));
                if (newYearText === null) return;
                var newYear = Number(String(newYearText).trim());
                if (!Number.isInteger(newYear) || newYear < 2000 || newYear > 2100) {
                    window.alert('Année invalide. Saisissez une année comprise entre 2000 et 2100.');
                    return;
                }
                if (!window.confirm('Modifier l’année de session de ' + candidateName + ' en ' + newYear + ' ?')) return;
                yearButton.disabled = true;
                api('rpc/update_candidate_year', {
                    method: 'POST',
                    body: { p_user_id: identity.id, p_new_year: newYear }
                }).then(function (result) {
                    if (!result) throw new Error('La modification n’a pas été confirmée.');
                    identity.annee = newYear;
<<<<<<< HEAD
                    yearLine.textContent = 'Année de session : ' + newYear;
=======
                    yearLine.textContent = yearLabel + ' : ' + newYear;
>>>>>>> 957a18d (Fix document title detection)
                }).catch(function (error) {
                    window.alert('Modification de l’année impossible : ' + (error.message || 'Erreur inconnue'));
                }).finally(function () {
                    yearButton.disabled = false;
                });
            });
            identityPrimaryActions.append(yearButton);
            var blockButton = node('button', 'admin-account-block-btn admin-delete-btn', identity.blocked ? 'Débloquer' : 'Bloquer le compte');
            blockButton.type = 'button';
            blockButton.disabled = !identity.id || identity.blockedStatusKnown !== true;
            blockButton.setAttribute('aria-label', (identity.blocked ? 'Débloquer' : 'Bloquer') + ' le compte ' + (identity.pseudo || identity.name || identity.email || 'candidat'));
            if (identity.blockedStatusKnown !== true) blockButton.title = 'Statut de blocage indisponible';
            blockButton.addEventListener('click', function () {
                var blocked = !identity.blocked;
                var accountName = identity.pseudo || identity.name || identity.email || 'ce candidat';
                if (!window.confirm((blocked ? 'Bloquer' : 'Débloquer') + ' le compte de ' + accountName + ' ?')) return;
                blockButton.disabled = true;
                api('rpc/set_account_blocked', {
                    method: 'POST',
                    body: { p_user_id: identity.id, p_blocked: blocked }
                }).then(function (result) {
                    if (result !== blocked) throw new Error('Le changement de statut n’a pas été confirmé.');
                    identity.blocked = blocked;
                    blockButton.textContent = blocked ? 'Débloquer' : 'Bloquer le compte';
                    blockButton.setAttribute('aria-label', (blocked ? 'Débloquer' : 'Bloquer') + ' le compte ' + accountName);
                    blockButton.classList.toggle('is-blocked', blocked);
                }).catch(function (error) {
                    window.alert('Modification du blocage impossible : ' + (error.message || 'Erreur inconnue'));
                }).finally(function () {
                    blockButton.disabled = false;
                });
            });
            blockButton.classList.toggle('is-blocked', Boolean(identity.blocked));
            var removeCacheButton = node('button', 'admin-delete-btn admin-cache-remove-btn', 'Supprimer le compte');
            removeCacheButton.type = 'button';
            removeCacheButton.setAttribute('aria-label', 'Supprimer définitivement le compte ' + (identity.pseudo || identity.name || identity.email || 'candidat'));
            removeCacheButton.addEventListener('click', function () {
                var accountName = identity.pseudo || identity.name || identity.email || 'ce candidat';
                var accountEmail = identity.email ? ' (' + identity.email + ')' : '';
                var warning = 'ATTENTION — SUPPRESSION DÉFINITIVE\n\n' +
                    'Vous allez supprimer totalement le compte de ' + accountName + accountEmail + '.\n\n' +
                    'Le compte Supabase Auth et les données liées seront supprimés selon les relations configurées. ' +
                    'Cette opération est irréversible. Les fichiers Storage appartenant au compte peuvent empêcher la suppression.\n\n' +
                    'Confirmez-vous la suppression définitive ?';
                if (!identity.id || !window.confirm(warning)) return;
                removeCacheButton.disabled = true;
                functionsApi('/functions/v1/admin-delete-account', {
                    method: 'POST',
                    body: { user_id: String(identity.id) }
                }).then(function (result) {
                    if (!result || result.deleted !== true || String(result.user_id) !== String(identity.id)) {
                        throw new Error('La suppression du compte n’a pas été confirmée par Supabase.');
                    }
                    target.dispatchEvent(new CustomEvent('og-admin-remove-candidate-cache', {
                        detail: { id: identity.id }
                    }));
                    // Recharger les données serveur après suppression : compteurs,
                    // listes par concours/année et vues administrateur restent synchronisés.
                    if (dashboardMode === 'admin' && root && !root.hidden) {
                        setStatus('Compte supprimé. Actualisation de l’espace administrateur…');
                        load();
                    }
                    window.alert(result.recreation_ready === true
                        ? 'Le compte ' + accountName + ' a été supprimé définitivement. L’adresse e-mail est libérée : le même compte peut être recréé immédiatement.'
                        : 'Le compte ' + accountName + ' a été supprimé définitivement. La remise à zéro du délai anti-abus n’a pas été confirmée ; attendez 15 minutes avant de recréer ce compte ou contactez le support.');
                }).catch(function (error) {
                    window.alert('Suppression impossible : ' + (error.message || 'Erreur inconnue') +
                        '\n\nAucun retrait du candidat de la liste n’a été effectué.');
                }).finally(function () {
                    removeCacheButton.disabled = false;
                });
            });
            identitySecondaryActions.append(removeCacheButton, blockButton);
        }
        var summary = node('div', 'og-candidate-profile-summary-card');
        var lastActivityDate = lastActivity && Number.isFinite(Date.parse(lastActivity))
            ? new Date(lastActivity).toLocaleDateString('fr-FR') : 'Non renseignée';
        [
            ['Fiches soumises', String(dossierItems.length)],
            ['Fiches validées', String(validatedSubmissions)],
            ['Dernière activité', lastActivityDate]
        ].forEach(function (entry) {
            var metric = node('div', 'og-candidate-profile-summary-item');
            metric.append(node('span', '', entry[0]), node('strong', '', entry[1]));
            summary.append(metric);
        });
        profileHero.append(summary, identityCard);
        target.append(profileHero);

        function accordion(title, className, contentBuilder, cvCandidate) {
            var details = node('details', 'og-candidate-profile-accordion' + (className ? ' ' + className : ''));
            var summary = node('summary');
            summary.append(node('span', '', title));
            if (cvCandidate) appendCandidateCvBadge(summary, cvCandidate);
            details.append(summary);
            var content = node('div', 'og-candidate-profile-accordion-content');
            contentBuilder(content);
            details.append(content);
            target.append(details);
            return details;
        }

        var isOdsCandidate = contestInfo.key === 'ODS';
        var odsWorkHistorySection = null;
        var odsWorkHistoryContent = null;
        if (isOdsCandidate) {
            accordion('Progression du parcours ODS', 'og-candidate-profile-ods-progress', function (content) {
                content.append(renderOdsCandidateTracking(candidate));
            });
            odsWorkHistorySection = accordion('Travaux ODS et historique des versions', 'og-candidate-profile-ods-works', function (content) {
                odsWorkHistoryContent = content;
                renderOdsWorkHistory(content, String(identity.id || ''));
            });
            odsWorkHistorySection.open = true;
        } else {
            var progressSection = node('section', 'og-candidate-profile-progress-card');
            progressSection.append(node('h4', '', 'Progression des modules 1 à 7'));
            var progressGrid = node('div', 'og-candidate-profile-progress-grid');
            for (var moduleNumber = 1; moduleNumber <= 7; moduleNumber += 1) {
                var moduleEvents = (Array.isArray(doctrine.progress_events) ? doctrine.progress_events : [])
                    .filter(function (event) {
                        return Number(String(event.module_id || '').match(/\\d+/)?.[0]) === moduleNumber;
                    });
                var status = moduleState(candidate, String(moduleNumber));
                var progressRow = node('article', 'og-candidate-profile-module-row ' + status.className);
                var copy = node('div', 'og-candidate-profile-module-copy');
                copy.append(node('strong', '', String(moduleNumber)));
                copy.append(node('span', '', status.label));
                var track = node('div', 'og-candidate-profile-module-track');
                track.setAttribute('role', 'img');
                track.setAttribute('aria-label', 'Module ' + moduleNumber + ' : ' + status.label);
                var fill = node('span', 'og-candidate-profile-module-fill');
                fill.style.width = status.className === 'is-ok' ? '100%' :
                    status.className === 'is-warning' ? '50%' : '0%';
                track.append(fill);
                progressRow.append(copy, track);
                if (moduleEvents.length) {
                    progressRow.append(node('small', 'og-candidate-profile-module-meta',
                        moduleEvents.length + ' activité(s) enregistrée(s)'));
                }
                progressGrid.append(progressRow);
            }
            if (!moduleEventsAvailable) {
                progressGrid.prepend(node('p', 'og-qcm-empty', 'Les données de progression sont momentanément indisponibles.'));
            }
            progressSection.append(progressGrid);
            accordion('Progression des modules 1 à 7', 'og-candidate-profile-progress', function (content) {
                content.append(progressSection);
            });
            accordion('Suivi d’admission', 'og-candidate-profile-admission', function (content) {
                content.append(renderOralTracking(candidate));
                content.append(renderCcpmTracking(candidate));
            });
        }

        accordion('Suivi CV', 'og-candidate-profile-dossiers', function (content) {
            var candidateId = String(candidate.candidate && candidate.candidate.id || '');
            var cvContestType = candidateContestInfo(candidate.candidate || {}).key === 'ODS' ? 'ODS' : 'BM4';
            if (cvContestType === 'ODS') {
                var odsDocuments = node('section', 'og-candidate-profile-documents');
                odsDocuments.append(node('h4', '', 'Documents transmis'));
                var odsCvStatus = node('p', 'og-qcm-empty', 'Recherche du CV ODS validé…');
                odsCvStatus.setAttribute('role', 'status');
                odsCvStatus.setAttribute('aria-live', 'polite');
                odsDocuments.append(odsCvStatus);
                content.append(odsDocuments);
                api('doctrine_submissions?select=id,type_document,version_number,original_filename,created_at,og_validated_at,evaluation_status&user_id=eq.' +
                    encodeURIComponent(candidateId) + '&concours=eq.ODS&type_document=eq.cv&evaluation_status=eq.valide_og&order=og_validated_at.desc,created_at.desc&limit=1')
                    .then(function (rows) {
                        odsCvStatus.remove();
                        if (!Array.isArray(rows) || !rows.length) {
                            odsDocuments.append(node('p', 'og-qcm-empty', 'Aucun CV ODS validé par l’Officier Guide dans le suivi des versions.'));
                            return;
                        }
                        var approvedCv = rows[0];
                        var approvedAt = approvedCv.og_validated_at || approvedCv.created_at;
                        var approvedDate = approvedAt && Number.isFinite(Date.parse(approvedAt))
                            ? new Date(approvedAt).toLocaleString('fr-FR') : 'Horodatage non renseigné';
                        var cvCard = node('article', 'og-candidate-profile-line og-ods-validated-cv');
                        cvCard.append(node('strong', '', (approvedCv.original_filename || 'CV ODS') + ' — V' + approvedCv.version_number));
                        cvCard.append(node('span', '', 'Validé par l’Officier Guide le ' + approvedDate));
                        var openCv = node('button', 'og-dashboard-ai-action is-primary', 'Consulter le CV dans la visionneuse');
                        openCv.type = 'button';
                        openCv.addEventListener('click', async function () {
                            openCv.disabled = true;
                            try {
                                if (!window.DoctrineViewer || typeof window.DoctrineViewer.openOdsSubmission !== 'function') {
                                    throw new Error('Visionneuse documentaire indisponible. Rechargez la page.');
                                }
                                await window.DoctrineViewer.openOdsSubmission(approvedCv.id, approvedCv.original_filename || 'CV ODS V' + approvedCv.version_number, '2');
                            } catch (error) {
                                window.alert('Ouverture du CV impossible : ' + (error.message || error));
                            } finally {
                                openCv.disabled = false;
                            }
                        });
                        cvCard.append(openCv);
                        odsDocuments.append(cvCard);
                    }).catch(function (error) {
                        odsCvStatus.textContent = 'Lecture du CV ODS validé impossible : ' + (error.message || error);
                        odsCvStatus.classList.add('is-error');
                    });
                return;
            }
            var cv = candidateCvs[candidate.candidate && candidate.candidate.id];
            var documents = node('section', 'og-candidate-profile-documents');
            documents.append(node('h4', '', 'Documents transmis'));
            if (cv) {
                documents.append(node('p', 'og-candidate-profile-line',
                    (cv.original_filename || 'CV candidat') + (cv.uploaded_at && Number.isFinite(Date.parse(cv.uploaded_at))
                        ? ' · Transmis le ' + new Date(cv.uploaded_at).toLocaleDateString('fr-FR') : '')));
                var downloadCvButton = node('button', 'og-dashboard-ai-action', 'Télécharger le document');
                downloadCvButton.type = 'button';
                downloadCvButton.addEventListener('click', function () {
                    downloadCandidateCv(candidate, cv, downloadCvButton);
                });
                documents.append(downloadCvButton);
                var aiButton = node('button', 'og-dashboard-ai-action is-primary', 'Contrôler le CV avec l’IA');
                aiButton.type = 'button';
                var aiStatus = node('p', 'og-dashboard-cv-ai-status', 'Recherche du rapport de correction déjà enregistré…');
                aiStatus.setAttribute('role', 'status');
                aiStatus.setAttribute('aria-live', 'polite');
                var aiResult = node('section', 'og-dashboard-cv-ai-result');
                aiResult.hidden = true;
                aiButton.addEventListener('click', async function () {
                    if (!window.confirm('Un nouveau contrôle du CV va être demandé à Google Gemini. Le rapport enregistré pour ce CV sera remplacé. Continuer ?')) return;
                    aiButton.disabled = true;
                    aiButton.textContent = 'Contrôle en cours…';
                    aiStatus.textContent = 'Analyse du CV selon le référentiel ' + cvContestType + (cvContestType === 'BM4' ? ' et chargement des rapports du jury BM4…' : ' et chargement des rapports des jurys ODS 2023 à 2026…');
                    aiStatus.classList.remove('is-error');
                    aiResult.hidden = false;
                    aiResult.replaceChildren(node('p', '', 'Gemini analyse le CV. Cela peut prendre quelques instants.'));
                    try {
                        var review = await functionsApi('/functions/v1/correct-fiche-ai', {
                            method: 'POST',
                            body: { document_type: 'candidate_cv', candidate_id: candidateId, contest_type: cvContestType }
                        });
                        var savedRecord = await saveCandidateCvAiReview(candidateId, cv.uploaded_at, review);
                        review = Object.assign({}, review, { generatedAt: savedRecord.generated_at });
                        renderCandidateCvAiResult(aiResult, review, candidate);
                        aiStatus.textContent = review.readable
                            ? 'Contrôle terminé et rapport enregistré. Il restera disponible dans cette fiche candidat pour les prochains accès.'
                            : 'Contrôle terminé avec des limites de lecture. Le rapport est enregistré et restera disponible.';
                        aiButton.textContent = 'Recontrôler le CV avec l’IA';
                    } catch (error) {
                        aiResult.replaceChildren();
                        aiStatus.textContent = 'Contrôle ou enregistrement du rapport impossible : ' + (error.message || error);
                        aiStatus.classList.add('is-error');
                    } finally {
                        aiButton.disabled = false;
                        if (!aiStatus.classList.contains('is-error') && aiButton.textContent === 'Contrôle en cours…') {
                            aiButton.textContent = 'Recontrôler le CV avec l’IA';
                        }
                    }
                });
                documents.append(aiButton, aiStatus, aiResult);
                loadCandidateCvAiReview(candidateId, cv.uploaded_at).then(function (saved) {
                    if (saved.current) {
                        renderCandidateCvAiResult(aiResult, saved.review, candidate);
                        aiResult.hidden = false;
                        aiButton.textContent = 'Recontrôler le CV avec l’IA';
                        aiStatus.textContent = 'Rapport de correction enregistré le ' +
                            new Date(saved.record.generated_at).toLocaleString('fr-FR') +
                            ' — disponible à chaque ouverture de cette fiche candidat.';
                    } else if (saved.previous) {
                        aiStatus.textContent = 'Un ancien rapport existe, mais le CV a été remplacé depuis. Un nouveau contrôle est nécessaire.';
                    } else {
                        aiStatus.textContent = 'Aucun rapport enregistré pour ce CV. Lancez le contrôle IA une seule fois ; le résultat sera conservé.';
                    }
                }).catch(function (error) {
                    aiStatus.textContent = 'Lecture du rapport enregistré impossible : ' + (error.message || error);
                    aiStatus.classList.add('is-error');
                });
            } else {
                documents.append(node('p', 'og-qcm-empty', cvStatusAvailable
                    ? 'Aucun document transmis dans le suivi des CV.'
                    : 'État des documents momentanément indisponible.'));
            }
            content.append(documents);
        }, candidate);

        // Séparation stricte des parcours : aucun référentiel ni barème BM4 dans une fiche ODS.
        if (isOdsCandidate) {
            target.append(renderOdsEvaluationOverview(String(identity.id || ''), odsWorkHistorySection, odsWorkHistoryContent));
        } else {
            // Le circuit de correction et de validation BM4 reste inchangé.
            target.append(renderAiCorrection(candidate));
        }
    }

    function openGuideCandidates() {
        var dialog = node('dialog', 'og-qcm-tracking-dialog og-candidate-list-dialog');
        var panel = node('section', 'og-qcm-tracking-panel');
        var header = node('header', 'og-qcm-tracking-header');
        var heading = node('div');
        heading.append(node('p', 'og-dashboard-kicker', dashboardMode === 'admin' ? 'ESPACE ADMINISTRATEUR / SUIVI GLOBAL' : 'ESPACE OFFICIER GUIDE / COHORTE'));
        if (dashboardMode === 'admin') heading.append(node('h2', '', 'Comptes candidats'));
        if (dashboardMode !== 'admin') {
            heading.append(node('h2', '', 'CANDIDATS — COHORTE RATTACHÉE'));
            heading.append(node('p', 'og-dashboard-muted', 'Utilisez les flèches pour passer d’un candidat à l’autre et afficher sa fiche individuelle.'));
        }
        var closeButton = node('button', 'og-dashboard-close', 'Fermer');
        closeButton.type = 'button';
        closeButton.addEventListener('click', function () { dialog.close(); dialog.remove(); });
        header.append(heading, closeButton);
        panel.append(header);
        var candidateSearchInput = null;
        var candidateSearchResults = null;
        if (dashboardMode === 'admin') {
            var searchLabel = node('label', 'og-admin-candidate-search-label', 'Rechercher un candidat');
            candidateSearchInput = document.createElement('input');
            candidateSearchInput.type = 'search';
            candidateSearchInput.className = 'og-admin-candidate-search';
            candidateSearchInput.placeholder = 'Pseudo, nom ou adresse courriel';
            candidateSearchInput.setAttribute('aria-label', 'Rechercher un candidat par pseudo, nom ou courriel');
            candidateSearchInput.value = '';
            searchLabel.append(candidateSearchInput);
            candidateSearchResults = node('div', 'og-admin-candidate-search-results');
            candidateSearchResults.hidden = true;
            candidateSearchResults.setAttribute('aria-live', 'polite');
        }
        var workspace = node('div', 'og-candidate-workspace og-admin-users-layout');
        var sidebar = node('div', 'og-admin-users-sidebar');
        var adminMoreDetails = null;
        var adminMoreContent = null;
        if (dashboardMode === 'admin') {
            adminMoreDetails = node('details', 'og-dashboard-candidate-group og-admin-candidate-more');
            adminMoreDetails.append(node('summary', 'og-dashboard-candidate-group-heading', 'Autres listes et rattachements'));
            adminMoreContent = node('div', 'og-admin-candidate-more-content');
            adminMoreDetails.append(adminMoreContent);
        }
        if (candidateSearchInput && candidateSearchResults) sidebar.append(searchLabel, candidateSearchResults);
        var regularCandidates = dashboardMode === 'admin' ? candidates.filter(function (candidate) { return !isOgCandidate(candidate); }) : candidates.slice();
        var ogCandidates = dashboardMode === 'admin' ? candidates.filter(isOgCandidate) : [];
        regularCandidates.sort(function (first, second) {
            var a = first.candidate || {}; var b = second.candidate || {};
            return String(a.pseudo || a.name || a.email || '').localeCompare(String(b.pseudo || b.name || b.email || ''), 'fr', { sensitivity: 'base' });
        });
        var currentYearCandidates = dashboardMode === 'admin'
            ? regularCandidates.filter(function (candidate) {
                return Number(candidate.candidate && candidate.candidate.annee) === 2027;
            })
            : regularCandidates.slice();
        var archiveYears = [];
        var archiveGroups = archiveYears.map(function (year) {
            return { year: year, candidates: regularCandidates.filter(function (candidate) {
                return Number(candidate.candidate && candidate.candidate.annee) === year;
            }) };
        });
        var unassignedYearCandidates = [];
        var group = dashboardMode === 'admin'
            ? node('details', 'og-dashboard-candidate-group og-dashboard-admin-candidate-group')
            : node('section', 'og-dashboard-candidate-group og-dashboard-admin-candidate-group');
        if (dashboardMode === 'admin') group.open = false;
        var latestYearCandidateCount = regularCandidates.filter(function (candidate) {
            return Number(candidate.candidate && candidate.candidate.annee) === 2027;
        }).length;
        var groupHeading = dashboardMode === 'admin'
            ? node('summary', 'og-dashboard-candidate-group-heading', 'TOTAL CANDIDATS 2027 — ' + latestYearCandidateCount + ' candidat(s)')
            : node('div', 'og-dashboard-candidate-group-heading', 'CANDIDATS DE LA COHORTE — ' + regularCandidates.length + ' candidat(s)');
        group.append(groupHeading);
        var detail = node('section', 'og-qcm-candidate-detail og-candidate-profile-detail');
        detail.setAttribute('aria-live', 'polite');
        var navigator = node('div', 'og-candidate-stepper');
        var previousButton = node('button', 'og-candidate-stepper-arrow', '‹');
        previousButton.type = 'button'; previousButton.setAttribute('aria-label', 'Candidat précédent');
        var current = node('div', 'og-candidate-stepper-current');
        var currentName = node('strong', 'og-candidate-stepper-name', 'Aucun candidat');
        var currentStatus = node('span', 'og-candidate-stepper-status', 'Aucun compte à afficher');
        var currentPosition = node('span', 'og-candidate-stepper-position', 'Candidat 0 / 0');
        current.append(currentName, currentStatus, currentPosition);
        var nextButton = node('button', 'og-candidate-stepper-arrow', '›');
        nextButton.type = 'button'; nextButton.setAttribute('aria-label', 'Candidat suivant');
<<<<<<< HEAD
        navigator.append(previousButton, current, nextButton);
        if (dashboardMode !== 'admin') group.append(navigator);
        var detailShell = dashboardMode === 'admin' ? node('section', 'og-admin-candidate-detail-shell') : null;
        if (detailShell) detailShell.append(navigator, detail);
        var overviewCandidates = currentYearCandidates.slice();
        overviewCandidates.sort(function (first, second) {
            var firstStatus = candidateFollowUpStatus(first);
            var secondStatus = candidateFollowUpStatus(second);
            var priority = { 'is-danger': 0, 'is-warning': 1, 'is-ok': 2 };
            var difference = (Object.prototype.hasOwnProperty.call(priority, firstStatus.className) ? priority[firstStatus.className] : 9) - (Object.prototype.hasOwnProperty.call(priority, secondStatus.className) ? priority[secondStatus.className] : 9);
            if (difference) return difference;
            var firstActivity = Date.parse(candidateLastActivity(first) || '') || 0;
            var secondActivity = Date.parse(candidateLastActivity(second) || '') || 0;
            if (firstActivity !== secondActivity) return firstActivity - secondActivity;
            var firstName = first.candidate || {};
            var secondName = second.candidate || {};
            return String(firstName.pseudo || firstName.name || '').localeCompare(
                String(secondName.pseudo || secondName.name || ''), 'fr', { sensitivity: 'base' });
        });
        var activeCandidates = dashboardMode === 'admin' ? overviewCandidates : currentYearCandidates.slice();
        if (dashboardMode === 'admin') {
            var overviewList = node('nav', 'og-admin-candidate-followup-list');
            overviewList.setAttribute('aria-label', 'Candidats classés par priorité de suivi');
            overviewCandidates.forEach(function (candidate, index) {
                var identity = candidate.candidate || {};
                var status = candidateFollowUpStatus(candidate);
                var records = submissions(candidate);
                var validated = validSubmissions(candidate);
                var lastActivity = candidateLastActivity(candidate);
                var row = node('button', 'og-admin-candidate-overview-row');
                row.type = 'button';
                row.dataset.candidateId = String(identity.id || '');
                var rowHeading = node('span', 'og-admin-candidate-overview-heading');
                var name = node('strong', '', identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné');
                var contest = candidateContestInfo(identity);
                rowHeading.append(name, node('span', 'og-candidate-follow-up-status ' + status.className, status.label));
                var context = node('span', 'og-admin-candidate-overview-context',
                    [contest.label, identity.specialty].filter(Boolean).join(' · ') || 'Parcours non renseigné');
                var rowMeta = node('span', 'og-admin-candidate-overview-meta');
                rowMeta.append(
                    node('span', '', records.length + ' fiche(s) soumise(s)'),
                    node('span', '', validated + ' validée(s)')
                );
                var activity = lastActivity && Number.isFinite(Date.parse(lastActivity))
                    ? new Date(lastActivity).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
                    : 'Non renseignée';
                var rowActivity = node('span', 'og-admin-candidate-overview-activity', 'Dernière activité · ' + activity);
                row.append(rowHeading, context, rowMeta, rowActivity);
                row.setAttribute('aria-pressed', 'false');
                row.addEventListener('click', function () {
                    activeCandidates = overviewCandidates;
                    overviewList.querySelectorAll('.og-admin-candidate-overview-row').forEach(function (item) {
                        var selected = item === row;
                        item.classList.toggle('is-selected', selected);
                        item.setAttribute('aria-pressed', String(selected));
                    });
                    showCandidate(index);
                });
                overviewList.append(row);
            });
            group.append(overviewList);
        }
        if (dashboardMode !== 'admin') {
            var guideContestGroups = node('div', 'og-dashboard-cohort-contest-groups');
            appendCandidateContestGroups(guideContestGroups, regularCandidates, function (contestCandidates, index) {
                activeCandidates = contestCandidates;
                showCandidate(index);
            });
            group.append(guideContestGroups);
        }
        sidebar.append(group);
        if (dashboardMode === 'admin') sidebar.append(adminMoreDetails);
=======
        navigator.append(previousButton, current, nextButton); group.append(navigator); sidebar.append(group);
        var guideContestGroups = dashboardMode === 'admin' ? [] : groupCandidatesByContest(regularCandidates);
        var activeCandidates = dashboardMode === 'admin'
            ? currentYearCandidates.slice()
            : (guideContestGroups[0] ? guideContestGroups[0].candidates : []);
>>>>>>> 957a18d (Fix document title detection)
        var selectedIndex = 0;
        if (dashboardMode !== 'admin') {
            if (!guideContestGroups.length) {
                group.append(node('p', 'og-qcm-empty', 'Aucun candidat n’est actuellement rattaché à votre cohorte.'));
            }
            guideContestGroups.forEach(function (contestGroup) {
                var contestDetails = node('details', 'og-dashboard-cohort-contest');
                contestDetails.open = contestGroup === guideContestGroups[0];
                contestDetails.append(node('summary', 'og-dashboard-cohort-contest-summary',
                    (contestGroup.contest === 'AUTRE' ? 'CONCOURS NON RENSEIGNÉ' : 'CONCOURS ' + contestGroup.contest) +
                    ' — ' + contestGroup.candidates.length + ' candidat(s)'));
                var contestList = node('nav', 'og-qcm-candidate-list');
                contestList.setAttribute('aria-label', 'Candidats ' +
                    (contestGroup.contest === 'AUTRE' ? 'sans concours renseigné' : contestGroup.contest));
                contestGroup.candidates.forEach(function (candidate, index) {
                    var identity = candidate.candidate || {};
                    var button = node('button', 'og-qcm-candidate-button');
                    button.type = 'button';
                    button.append(node('strong', '', identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné'));
                    appendCandidateCvBadge(button, candidate);
                    button.append(node('span', '', [identity.email, candidateContestLabel(identity)].filter(Boolean).join(' · ')));
                    button.addEventListener('click', function () {
                        activeCandidates = contestGroup.candidates;
                        showCandidate(index);
                    });
                    contestList.append(button);
                });
                contestDetails.append(contestList);
                group.append(contestDetails);
            });
        }
        function showCandidate(index) {
            if (!activeCandidates.length) {
                currentName.textContent = 'Aucun candidat'; currentStatus.textContent = 'Aucun compte à afficher'; currentPosition.textContent = 'Candidat 0 / 0';
                previousButton.disabled = true; nextButton.disabled = true;
                detail.replaceChildren(node('p', 'og-qcm-empty', 'Aucun candidat n’est disponible.')); return;
            }
            selectedIndex = Math.max(0, Math.min(index, activeCandidates.length - 1));
            var candidate = activeCandidates[selectedIndex]; var identity = candidate.candidate || {};
            var dossierCount = submissions(candidate).length;
            var followUp = candidateFollowUpStatus(candidate);
            currentName.textContent = identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné';
            currentStatus.className = 'og-candidate-stepper-status og-candidate-follow-up-status ' + followUp.className;
            currentStatus.hidden = dossierCount === 0;
            currentStatus.textContent = '';
            currentPosition.textContent = 'Candidat ' + (selectedIndex + 1) + ' / ' + activeCandidates.length;
            previousButton.disabled = selectedIndex === 0; nextButton.disabled = selectedIndex === activeCandidates.length - 1;
            renderCandidateProfileDetail(detail, candidate);
        }
        previousButton.addEventListener('click', function () { showCandidate(selectedIndex - 1); });
        nextButton.addEventListener('click', function () { showCandidate(selectedIndex + 1); });
        if (dashboardMode === 'admin') {
            appendAdminContestGroups(adminMoreContent, regularCandidates, function (contestCandidates, index) {
                activeCandidates = contestCandidates;
                showCandidate(index);
            });
        }
        if (candidateSearchInput && candidateSearchResults) {
            function renderSearchResults() {
                var term = candidateSearchInput.value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
                candidateSearchResults.replaceChildren();
                candidateSearchResults.hidden = !term;
                if (!term) return;
                var matches = candidates.filter(function (candidate) {
                    var identity = candidate.candidate || {};
                    return [identity.pseudo, identity.name, identity.email, identity.grade, identity.id]
                        .join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')
                        .includes(term);
                });
                if (!matches.length) {
                    candidateSearchResults.append(node('p', 'og-dashboard-empty', 'Aucun candidat ne correspond à cette recherche.'));
                    return;
                }
                matches.slice(0, 8).forEach(function (candidate) {
                    var identity = candidate.candidate || {};
                    var result = node('button', 'og-admin-candidate-search-result');
                    result.type = 'button';
                    result.dataset.candidateId = String(identity.id || '');
                    result.append(node('strong', '', identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné'));
                    result.append(node('span', '', [identity.email, identity.grade].filter(Boolean).join(' · ') || 'Compte candidat'));
                    result.addEventListener('click', function () {
                        activeCandidates = [candidate];
                        showCandidate(0);
                        candidateSearchResults.hidden = true;
                        detail.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                    candidateSearchResults.append(result);
                });
                if (matches.length > 8) {
                    candidateSearchResults.append(node('p', 'og-dashboard-muted', 'Affinez la recherche pour réduire les résultats.'));
                }
            }
            candidateSearchInput.addEventListener('input', renderSearchResults);
            candidateSearchInput.addEventListener('keydown', function (event) {
                if (event.key === 'Enter') {
                    var firstResult = candidateSearchResults.querySelector('button');
                    if (firstResult) {
                        event.preventDefault();
                        firstResult.click();
                    }
                }
            });
        }
        function createAccountProfileNavigator(itemLabel, groupLabel, items, targetDetail) {
            var navigator = node('div', 'og-candidate-stepper');
            navigator.setAttribute('aria-label', 'Navigation ' + groupLabel);
            var previous = node('button', 'og-candidate-stepper-arrow', '‹');
            previous.type = 'button';
            previous.setAttribute('aria-label', itemLabel + ' précédent');
            var current = node('div', 'og-candidate-stepper-current');
            var name = node('strong', 'og-candidate-stepper-name', 'Aucun compte');
            var status = node('span', 'og-candidate-stepper-status', 'Aucun compte à afficher');
            var position = node('span', 'og-candidate-stepper-position', itemLabel + ' 0 / 0');
            current.append(name, status, position);
            var next = node('button', 'og-candidate-stepper-arrow', '›');
            next.type = 'button';
            next.setAttribute('aria-label', itemLabel + ' suivant');
            navigator.append(previous, current, next);
            var index = 0;
            function display(nextIndex) {
                if (!items.length) {
                    name.textContent = 'Aucun compte';
                    status.textContent = 'Aucun compte à afficher';
                    position.textContent = itemLabel + ' 0 / 0';
                    previous.disabled = true;
                    next.disabled = true;
                    targetDetail.replaceChildren(node('p', 'og-qcm-empty',
                        itemLabel === 'Officier Guide' ? 'Aucun Officier Guide.' : 'Aucun candidat de la promotion 2026.'));
                    return;
                }
                index = Math.max(0, Math.min(nextIndex, items.length - 1));
                var selected = items[index];
                var identity = selected.candidate || {};
                name.textContent = identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné';
                status.textContent = itemLabel === 'Officier Guide'
                    ? (identity.email || identity.specialty || 'Profil à compléter')
                    : (identity.email || identity.grade || 'Candidat');
                current.querySelectorAll('[data-cv-badge-candidate-id]').forEach(function (badge) { badge.remove(); });
                if (itemLabel === 'Candidat') appendCandidateCvBadge(current, selected);
                position.textContent = itemLabel + ' ' + (index + 1) + ' / ' + items.length;
                previous.disabled = index === 0;
                next.disabled = index === items.length - 1;
                targetDetail.replaceChildren();
                renderCandidateProfileDetail(targetDetail, selected);
            }
            previous.addEventListener('click', function () { display(index - 1); });
            next.addEventListener('click', function () { display(index + 1); });
            display(0);
            return navigator;
        }

        if (dashboardMode === 'admin') {
            archiveGroups.forEach(function (archiveGroup) {
                var archiveSection = node('details', 'og-dashboard-candidate-group og-dashboard-admin-archive');
                archiveSection.append(node('summary', 'og-dashboard-candidate-group-heading',
                    'CANDIDATS ' + archiveGroup.year + ' — ' + archiveGroup.candidates.length + ' candidat(s)'));
                archiveSection.append(createAccountProfileNavigator(
                    'Candidat', 'Promotion ' + archiveGroup.year, archiveGroup.candidates, detail
                ));
                adminMoreContent.append(archiveSection);
            });

            if (unassignedYearCandidates.length) {
                var unassignedYearSection = node('details', 'og-dashboard-candidate-group og-dashboard-admin-archive og-dashboard-admin-unassigned-year');
                unassignedYearSection.append(node('summary', 'og-dashboard-candidate-group-heading',
                    'ANNÉE DE SESSION À RENSEIGNER — ' + unassignedYearCandidates.length + ' candidat(s)'));
                var unassignedYearList = node('nav', 'og-qcm-candidate-list');
                unassignedYearList.setAttribute('aria-label', 'Candidats dont l’année de session BM4 est à renseigner');
                unassignedYearCandidates.forEach(function (candidate, index) {
                    var identity = candidate.candidate || {};
                    var button = node('button', 'og-qcm-candidate-button');
                    button.type = 'button';
                    button.append(node('strong', '', identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné'));
                    button.append(node('span', '', identity.email || 'Année non renseignée'));
                    button.addEventListener('click', function () {
                        activeCandidates = unassignedYearCandidates;
                        showCandidate(index);
                    });
                    unassignedYearList.append(button);
                });
                unassignedYearSection.append(unassignedYearList);
                adminMoreContent.append(unassignedYearSection);
            }
        }
        if (dashboardMode === 'admin') {
            var cohortSection = node('section', 'og-dashboard-admin-cohorts');
            cohortSection.append(node('h3', 'og-dashboard-candidate-group-heading', 'COHORTES PAR OFFICIER GUIDE'));
            var candidateById = new Map(regularCandidates.map(function (candidate) {
                return [String(candidate.candidate && candidate.candidate.id || ''), candidate];
            }));
            var cohortMap = new Map();
            (Array.isArray(adminCohortAssignments) ? adminCohortAssignments : []).forEach(function (assignment) {
                var candidate = candidateById.get(String(assignment.candidate_id || ''));
                if (!candidate || !assignment.guide_id) return;
                var key = String(assignment.guide_id);
                if (!cohortMap.has(key)) cohortMap.set(key, {
                    guideId: key,
                    pseudo: assignment.guide_pseudo || assignment.guide_name || assignment.guide_email || 'Officier Guide',
                    candidates: []
                });
                cohortMap.get(key).candidates.push(candidate);
            });
            var cohortGroups = Array.from(cohortMap.values()).sort(function (first, second) {
                return first.pseudo.localeCompare(second.pseudo, 'fr', { sensitivity: 'base' });
            });
            cohortGroups.forEach(function (cohort) {
                cohort.candidates.sort(function (first, second) {
                    var a = first.candidate || {}; var b = second.candidate || {};
                    return String(a.pseudo || a.name || a.email || '').localeCompare(
                        String(b.pseudo || b.name || b.email || ''), 'fr', { sensitivity: 'base' });
                });
                var cohortDetails = node('details', 'og-dashboard-candidate-group og-dashboard-admin-cohort');
                cohortDetails.append(node('summary', 'og-dashboard-candidate-group-heading',
                    'COHORTE — ' + cohort.pseudo + ' (' + cohort.candidates.length + ')'));
<<<<<<< HEAD
                var cohortList = node('nav', 'og-qcm-candidate-list');
                cohortList.setAttribute('aria-label', 'Candidats de la cohorte ' + cohort.pseudo);
                appendCandidateContestGroups(cohortList, cohort.candidates, function (contestCandidates, index) {
                    activeCandidates = contestCandidates;
                    showCandidate(index);
                }, function (candidate, removeButton) {
                    var candidateId = String(candidate.candidate && candidate.candidate.id || '');
                    var candidateLabel = candidate.candidate && (candidate.candidate.pseudo || candidate.candidate.name || candidate.candidate.email) || 'ce candidat';
                    if (!candidateId || !window.confirm('Retirer ' + candidateLabel + ' de la cohorte de ' + cohort.pseudo + ' ?\n\nSeul le rattachement à cet Officier Guide sera supprimé. Le compte, les données et la progression du candidat seront conservés.')) return;
                    removeButton.disabled = true;
                    removeButton.textContent = 'Retrait…';
                    api('rpc/remove_admin_candidate_from_cohort', {
                        method: 'POST',
                        body: { p_candidate_id: candidateId, p_guide_id: cohort.guideId }
                    }).then(function (removed) {
                        if (removed !== true) throw new Error('Le rattachement n’a pas été supprimé.');
                        adminCohortAssignments = (Array.isArray(adminCohortAssignments) ? adminCohortAssignments : []).filter(function (assignment) {
                            return !(String(assignment.candidate_id || '') === candidateId && String(assignment.guide_id || '') === cohort.guideId);
                        });
                        dialog.close();
                        dialog.remove();
                        openGuideCandidates();
                        setStatus(candidateLabel + ' a été retiré de la cohorte de ' + cohort.pseudo + '. Les données du candidat sont conservées.');
                    }).catch(function (error) {
                        removeButton.disabled = false;
                        removeButton.textContent = 'Retirer';
                        window.alert('Impossible de retirer ce candidat : ' + error.message);
                    });
=======
                groupCandidatesByContest(cohort.candidates).forEach(function (contestGroup) {
                    var contestDetails = node('details', 'og-dashboard-cohort-contest');
                    contestDetails.append(node('summary', 'og-dashboard-cohort-contest-summary',
                        (contestGroup.contest === 'AUTRE' ? 'CONCOURS NON RENSEIGNÉ' : 'CONCOURS ' + contestGroup.contest) +
                        ' — ' + contestGroup.candidates.length + ' candidat(s)'));
                    var cohortList = node('nav', 'og-qcm-candidate-list');
                    cohortList.setAttribute('aria-label', 'Candidats ' +
                        (contestGroup.contest === 'AUTRE' ? 'sans concours renseigné' : contestGroup.contest) +
                        ' de la cohorte ' + cohort.pseudo);
                    contestGroup.candidates.forEach(function (candidate, index) {
                        var identity = candidate.candidate || {};
                        var button = node('button', 'og-qcm-candidate-button');
                        button.type = 'button';
                        button.append(node('strong', '', identity.pseudo || identity.name || identity.email || 'Pseudo non renseigné'));
                        appendCandidateCvBadge(button, candidate);
                        button.append(node('span', '', [identity.email, candidateContestLabel(identity)].filter(Boolean).join(' · ') || identity.grade || 'Candidat'));
                        button.addEventListener('click', function () {
                            activeCandidates = contestGroup.candidates;
                            showCandidate(index);
                        });
                        cohortList.append(button);
                    });
                    contestDetails.append(cohortList);
                    cohortDetails.append(contestDetails);
>>>>>>> 957a18d (Fix document title detection)
                });
                cohortSection.append(cohortDetails);
            });
            if (!cohortGroups.length) cohortSection.append(node('p', 'og-qcm-empty',
                'Aucun candidat n’est actuellement rattaché à un Officier Guide.'));
            adminMoreContent.append(cohortSection);
        }
        if (dashboardMode === 'admin') {
            var ogGroup = node('details', 'og-dashboard-candidate-group og-dashboard-admin-og-group');
            ogGroup.append(node('summary', 'og-dashboard-candidate-group-heading', 'OFFICIERS GUIDES — ' + ogCandidates.length + ' compte(s)'));
            var ogGroupItems = node('div', 'og-dashboard-candidate-group-items');
            ogGroupItems.append(createAccountProfileNavigator(
                'Officier Guide', 'Comptes', ogCandidates, detail
            ));
            ogGroup.append(ogGroupItems); sidebar.append(ogGroup); adminMoreContent.append(ogGroup);
        }
        workspace.append(sidebar, detailShell || detail); panel.append(workspace); showCandidate(0);
        dialog.append(panel);
        dialog.addEventListener('click', function (event) { if (event.target === dialog) { dialog.close(); dialog.remove(); } });
        document.body.append(dialog); dialog.showModal();
        var targetCandidateId = odsCandidateToOpen;
        odsCandidateToOpen = null;
        if (candidateSearchInput) {
            if (targetCandidateId) candidateSearchInput.value = String(targetCandidateId);
            candidateSearchInput.focus();
            candidateSearchInput.dispatchEvent(new Event('input'));
            if (targetCandidateId) {
                var targetResult = candidateSearchResults.querySelector('[data-candidate-id="' + String(targetCandidateId).replace(/"/g, '') + '"]');
                if (targetResult) targetResult.click();
            }
        } else if (targetCandidateId) {
            var targetButton = dialog.querySelector('[data-candidate-id="' + String(targetCandidateId).replace(/"/g, '') + '"]');
            if (targetButton) targetButton.click();
        }
    }

    function renderAdminQueue() {
        if (!adminQueueNode || dashboardMode !== 'admin') return;
        var entries = [
            { key: 'attention', title: 'Candidats à surveiller', action: openGuideCandidates },
            { key: 'ai', title: 'Corrections IA en attente', action: openGuideCandidates },
            { key: 'cv', title: 'CV à télécharger', action: openGuideCandidates },
            { key: 'retex', title: 'RETEX non lus', action: openAdminRetex },
            { key: 'signalements', title: 'Signalements à traiter', action: openAdminSignalements },
            { key: 'propositions', title: 'Propositions de cours à traiter', action: openAdminCourseProposals }
        ];
        adminQueueNode.replaceChildren();
        adminQueueNode.append(node('h3', '', 'À traiter'));
        var summary = node('p', 'og-dashboard-muted', 'Les priorités de suivi sont mises à jour automatiquement.');
        adminQueueNode.append(summary);
        var list = node('div', 'og-dashboard-admin-queue-items');
        entries.forEach(function (entry) {
            var value = adminQueueValues[entry.key];
            var item = node('button', 'og-dashboard-admin-queue-item');
            item.type = 'button';
            item.classList.toggle('is-clear', value === 0);
            item.setAttribute('aria-label', entry.title + ' : ' + (value === null || value === undefined ? 'chargement' : value));
            item.append(node('strong', 'og-dashboard-admin-queue-count',
                value === null || value === undefined ? '…' : String(value)));
            item.append(node('span', 'og-dashboard-admin-queue-title', entry.title));
            item.addEventListener('click', entry.action);
            list.append(item);
        });
        adminQueueNode.append(list);
        if (entries.every(function (entry) { return adminQueueValues[entry.key] === 0; })) {
            summary.textContent = 'Aucune action en attente.';
            adminQueueNode.classList.add('is-clear');
        } else {
            adminQueueNode.classList.remove('is-clear');
        }
    }

    function openAdminCourseProposals() {
        if (!courseProposalArea) return;
        courseProposalArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
        var heading = courseProposalArea.querySelector('.og-dashboard-course-proposals h3');
        if (heading) heading.focus({ preventScroll: true });
    }

    function setAdminQueueCount(key, count) {
        adminQueueValues[key] = count;
        renderAdminQueue();
    }

    function refreshAdminSignalementBadge(badge) {
        if (dashboardMode !== 'admin' || !badge) return;
        Promise.all([
            api('guide_signalements?select=id,status&limit=500'),
            api('doctrine_signalements?select=id,status&limit=500'),
            api('question_reports?select=id,status&limit=500')
        ]).then(function (sources) {
            var pending = sources.reduce(function (total, rows) {
                return total + (Array.isArray(rows) ? rows.filter(function (row) {
                    return !['resolved', 'closed'].includes(String(row.status || '').toLowerCase());
                }).length : 0);
            }, 0);
            badge.textContent = String(pending);
            badge.hidden = pending === 0;
            badge.setAttribute('aria-label', pending + ' signalement(s) en attente de traitement');
            setAdminQueueCount('signalements', pending);
        }).catch(function () {
            // En cas d'indisponibilité temporaire, ne pas afficher un compteur trompeur.
            badge.hidden = true;
            setAdminQueueCount('signalements', null);
        });
    }

    function refreshAdminRetexBadge(badge) {
        if (dashboardMode !== 'admin' || !badge) return;
        Promise.all([
            api('retex_responses?select=id&limit=2000'),
            api('guide_retex_reports?select=id&limit=2000'),
            api('doctrine_retex_reads?select=source,retex_id&limit=10000')
        ]).then(function (results) {
            var readMap = Object.create(null);
            (Array.isArray(results[2]) ? results[2] : []).forEach(function (entry) {
                readMap[String(entry.source) + ':' + String(entry.retex_id)] = true;
            });
            var total = 0;
            (Array.isArray(results[0]) ? results[0] : []).forEach(function (row) {
                if (!readMap['qcm:' + String(row.id)]) total += 1;
            });
            (Array.isArray(results[1]) ? results[1] : []).forEach(function (row) {
                if (!readMap['guide:' + String(row.id)]) total += 1;
            });
            badge.textContent = String(total);
            badge.hidden = total === 0;
            badge.setAttribute('aria-label', total + ' RETEX non lu(s)');
            setAdminQueueCount('retex', total);
        }).catch(function () {
            badge.hidden = true;
            setAdminQueueCount('retex', null);
        });
    }
    function latestOdsSubmissionRows(odsCandidateIds) {
        if (!odsSubmissionsAvailable) return [];
        var sorted = odsSubmissions.filter(function (row) {
            return odsCandidateIds.has(String(row.user_id || '')) &&
                ['cv', 'synthese', 'question_associee'].includes(String(row.type_document || '').toLowerCase());
        }).slice().sort(function (first, second) {
            var dateDifference = Date.parse(second.created_at || '') - Date.parse(first.created_at || '');
            if (Number.isFinite(dateDifference) && dateDifference !== 0) return dateDifference;
            return Number(second.version_number || 0) - Number(first.version_number || 0);
        });
        var latest = new Map();
        sorted.forEach(function (row) {
            var key = String(row.user_id) + ':' + String(row.type_document).toLowerCase();
            if (!latest.has(key)) latest.set(key, row);
        });
        return Array.from(latest.values());
    }

    function renderOdsIndicators() {
        var odsCandidates = candidates.filter(function (candidate) {
            var candidateId = String(candidate.candidate && candidate.candidate.id || '');
            var isOds = candidateContestInfo(candidate.candidate || {}).key === 'ODS';
            var isInCohort = dashboardMode !== 'admin' || adminCohortAssignments.some(function (assignment) {
                return String(assignment.candidate_id || '') === candidateId && !!assignment.guide_id;
            });
            return isOds && isInCohort;
        });
        if (!odsCandidates.length) return;

        var odsCandidateIds = new Set(odsCandidates.map(function (candidate) {
            return String(candidate.candidate && candidate.candidate.id || '');
        }).filter(Boolean));
        var latestRows = latestOdsSubmissionRows(odsCandidateIds);
        var activeIds = new Set(latestRows.map(function (row) { return String(row.user_id); }));
        odsCandidates.forEach(function (candidate) {
            var identity = candidate.candidate || {};
            var userId = String(identity.id || '');
            var events = candidate.doctrine && Array.isArray(candidate.doctrine.progress_events)
                ? candidate.doctrine.progress_events : [];
            if (events.some(function (event) {
                return String(event.concours || '').trim().toUpperCase() === 'ODS' ||
                    String(event.module_id || '').toLowerCase().includes('ods');
            })) activeIds.add(userId);
        });

        var pendingStatuses = ['a_evaluer', 'diagnostic_ia_termine', 'a_revoir_og', 'deposee'];
        var queueRows = latestRows.filter(function (row) {
            var status = String(row.evaluation_status || '').trim().toLowerCase();
            return !status || pendingStatuses.includes(status);
        }).sort(function (first, second) {
            return Date.parse(first.created_at || '') - Date.parse(second.created_at || '');
        });
        var candidateById = new Map(odsCandidates.map(function (candidate) {
            return [String(candidate.candidate && candidate.candidate.id || ''), candidate];
        }));

        var section = node('section', 'og-ods-dashboard-indicators');
        section.setAttribute('aria-label', 'Indicateurs automatiques du parcours ODS');
        section.append(node('h3', 'og-dashboard-metrics-heading', 'PILOTAGE DU PARCOURS ODS'));
        section.append(node('p', 'og-dashboard-muted', 'Indicateurs calculés à partir des activités et des dernières versions enregistrées. Ils ne constituent ni une note ni une décision de concours.'));
        var cards = node('div', 'og-ods-indicator-grid');

        function addMetric(label, value, detail, action) {
            var card = node(action ? 'button' : 'article', 'og-ods-indicator-card' + (action ? ' is-action' : ''));
            if (action) {
                card.type = 'button';
                card.addEventListener('click', action);
            }
            card.append(node('span', 'og-ods-indicator-label', label));
            card.append(node('strong', 'og-ods-indicator-value', String(value)));
            card.append(node('small', 'og-ods-indicator-detail', detail));
            cards.append(card);
        }

        addMetric('CANDIDATS ODS', odsCandidates.length, 'candidats de la cohorte affichée');
        addMetric('ACTIVITÉ ENGAGÉE', activeIds.size, 'candidats ayant commencé une activité ODS');
        addMetric('TRAVAUX DÉPOSÉS', odsSubmissionsAvailable ? latestRows.length : '—',
            odsSubmissionsAvailable ? 'dernières versions des trois travaux' : 'données des travaux indisponibles');
        addMetric('ACTIONS À EXAMINER', odsSubmissionsAvailable ? queueRows.length : '—',
            odsSubmissionsAvailable ? 'dernières versions en attente' : 'file indisponible',
            function () {
                var queue = section.querySelector('.og-ods-action-queue');
                if (queue) queue.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
        section.append(cards);

        var queue = node('section', 'og-ods-action-queue');
        queue.append(node('div', 'og-ods-action-queue-heading', 'Actions à examiner'));
        if (!odsSubmissionsAvailable) {
            queue.append(node('p', 'og-dashboard-muted', 'Les dépôts ODS n’ont pas pu être chargés. Aucun compteur de travaux ou d’actions n’est présenté comme fiable.'));
        } else if (!queueRows.length) {
            queue.append(node('p', 'og-dashboard-muted', 'Aucune action ODS en attente. Toutes les dernières versions sont traitées ou validées.'));
        } else {
            var list = node('div', 'og-ods-action-queue-list');
            queueRows.slice(0, 12).forEach(function (row) {
                var candidate = candidateById.get(String(row.user_id));
                var identity = candidate && candidate.candidate || {};
                var typeLabels = { cv: 'CV ODS', synthese: 'Note de synthèse', question_associee: 'Question associée' };
                var statusLabels = {
                    a_evaluer: 'Diagnostic IA à effectuer',
                    diagnostic_ia_termine: 'Diagnostic IA disponible · examen OG',
                    a_revoir_og: 'Observations OG à traiter',
                    deposee: 'Dépôt à examiner'
                };
                var item = node('button', 'og-ods-action-queue-item');
                item.type = 'button';
                item.append(node('strong', 'og-ods-action-candidate',
                    identity.pseudo || identity.name || identity.email || 'Candidat ODS'));
                item.append(node('span', 'og-ods-action-description',
                    (typeLabels[String(row.type_document || '').toLowerCase()] || 'Travail ODS') +
                    ' · V' + String(row.version_number || '1')));
                item.append(node('small', 'og-ods-action-status',
                    statusLabels[String(row.evaluation_status || '').toLowerCase()] || 'À examiner'));
                item.addEventListener('click', function () {
                    odsCandidateToOpen = String(row.user_id);
                    openGuideCandidates();
                });
                list.append(item);
            });
            queue.append(list);
            if (queueRows.length > 12) {
                queue.append(node('p', 'og-dashboard-muted', (queueRows.length - 12) + ' autre(s) action(s) à afficher dans les fiches candidats.'));
            }
        }
        section.append(queue);
        metricsNode.append(section);
    }

    function updateOdsExerciseLibraryVisibility() {
        if (!exerciseLibraryEntryNode) return;
        var hasOdsCandidates = candidates.some(function (candidate) {
            var identity = candidate.candidate || {};
            var candidateId = String(identity.id || '');
            if (candidateContestInfo(identity).key !== 'ODS') return false;
            if (dashboardMode !== 'admin') return true;
            return adminCohortAssignments.some(function (assignment) {
                return String(assignment.candidate_id || '') === candidateId && !!assignment.guide_id;
            });
        });
        exerciseLibraryEntryNode.hidden = !hasOdsCandidates;
        if (!hasOdsCandidates) {
            var toggle = exerciseLibraryEntryNode.querySelector('.og-dashboard-library-entry-toggle');
            var content = exerciseLibraryEntryNode.querySelector('.og-dashboard-library-entry-content');
            if (toggle) toggle.setAttribute('aria-expanded', 'false');
            if (content) content.hidden = true;
        }
    }

    function renderMetrics() {
        metricsNode.replaceChildren();
        updateOdsExerciseLibraryVisibility();
        var ready = candidates.filter(function (candidate) { return !attention(candidate); }).length;
        var pendingAiCount = candidates.reduce(function (total, candidate) {
            return total + pendingAiCorrectionCount(candidate);
        }, 0);
        var pendingCvCount = Object.keys(candidateCvs).filter(function (candidateId) {
            return !hasDownloadedCv(candidateId, candidateCvs[candidateId]);
        }).length;
        if (dashboardMode === 'admin') {
            adminQueueValues.attention = candidates.length - ready;
            adminQueueValues.ai = pendingAiCount;
            adminQueueValues.cv = pendingCvCount;
            var pilotageHeading = node('h3', 'og-dashboard-metrics-heading og-dashboard-admin-pilotage-heading', 'PILOTAGE');
            metricsNode.append(pilotageHeading);
            renderAdminQueue();
        }
        [
            ['COMPTES UTILISATEURS', candidates.length, dashboardMode === 'admin' ? 'candidats et Officiers Guides' : 'cohorte rattachée']
        ].forEach(function (metric) {
            var card = node('button', 'og-dashboard-metric og-dashboard-metric-action og-dashboard-candidates-tracking og-dashboard-admin-overview-card');
            card.type = 'button';
            card.dataset.guideAction = 'candidates-tracking';
            card.addEventListener('click', openGuideCandidates);
            var metricLabel = node('span', 'og-dashboard-metric-label', metric[0]);
            card.append(metricLabel);
            // Pastille IA : fiches de proposition et supports oraux en attente.
            var pendingFicheCount = pendingAiCount;
            var pendingAiBadge = node('span', 'og-dashboard-ai-pending-badge og-dashboard-ai-metric-badge');
            pendingAiBadge.textContent = String(pendingFicheCount);
            pendingAiBadge.hidden = pendingFicheCount === 0;
            pendingAiBadge.setAttribute('role', 'status');
            pendingAiBadge.setAttribute('aria-live', 'polite');
            pendingAiBadge.setAttribute('aria-label', pendingFicheCount + ' fiche(s) en attente de correction IA');
            card.append(pendingAiBadge);

            // Pastille CV : dépôts non encore téléchargés par l’Officier Guide.
            var pendingCvBadge = node('span', 'og-dashboard-ai-pending-badge og-dashboard-cv-pending-badge');
            pendingCvBadge.textContent = String(pendingCvCount);
            pendingCvBadge.hidden = pendingCvCount === 0;
            pendingCvBadge.setAttribute('role', 'status');
            pendingCvBadge.setAttribute('aria-live', 'polite');
            pendingCvBadge.setAttribute('aria-label', pendingCvCount + ' CV déposé(s)');
            card.append(pendingCvBadge);
            card.append(node('strong', 'og-dashboard-metric-value', String(metric[1])));
            card.append(node('small', '', metric[2]));
            metricsNode.append(card);
        });

        if (dashboardMode === 'admin') {
            var questionBankCard = node('button', 'og-dashboard-metric og-dashboard-metric-action og-dashboard-qcm-questions og-dashboard-admin-overview-card');
            questionBankCard.type = 'button';
            questionBankCard.dataset.guideAction = 'qcm-major-questions';
            questionBankCard.append(node('span', 'og-dashboard-metric-label', 'GESTION DES QUESTIONS QCM-MAJOR'));
            var questionCountValue = node('strong', 'og-dashboard-metric-value', '0');
            questionCountValue.setAttribute('aria-label', 'Nombre de questions dans la base');
            questionBankCard.append(questionCountValue);
            questionBankCard.append(node('small', '', 'Ajouter, modifier, supprimer, classer et rechercher'));
            if (window.DoctrineQcmQuestions && typeof window.DoctrineQcmQuestions.count === 'function') {
                window.DoctrineQcmQuestions.count().then(function (count) {
                    questionCountValue.textContent = String(count);
                }).catch(function () {
                    questionCountValue.textContent = '0';
                });
            }
            questionBankCard.addEventListener('click', function () {
                if (window.DoctrineQcmQuestions && typeof window.DoctrineQcmQuestions.open === 'function') {
                    window.DoctrineQcmQuestions.open();
                } else {
                    window.alert('Le gestionnaire de questions QCM-MAJOR n’est pas disponible. Actualisez la page.');
                }
            });
            metricsNode.append(questionBankCard);
        } else {
            var attentionCard = node('article', 'og-dashboard-metric');
            attentionCard.append(node('span', 'og-dashboard-metric-label', 'À ACCOMPAGNER'));
            attentionCard.append(node('strong', 'og-dashboard-metric-value', String(candidates.length - ready)));
            attentionCard.append(node('small', '', 'activité ou résultats à suivre'));
            metricsNode.append(attentionCard);
        }

        var qcmTrackingCard = node('button', 'og-dashboard-metric og-dashboard-metric-action og-dashboard-qcm-tracking' + (dashboardMode === 'admin' ? ' og-dashboard-admin-overview-card' : ''));
        qcmTrackingCard.type = 'button';
        qcmTrackingCard.dataset.guideAction = 'qcm-major-tracking';
        qcmTrackingCard.append(node('span', 'og-dashboard-metric-label', 'SUIVI QCM-MAJOR'));
        qcmTrackingCard.append(node('strong', 'og-dashboard-metric-value', String(candidates.length)));
        qcmTrackingCard.append(node('small', '', dashboardMode === 'admin'
            ? 'Suivi individuel des candidats QCM-MAJOR'
            : 'Suivi individuel par candidat de ma cohorte'));
        qcmTrackingCard.addEventListener('click', openGuideQcmTracking);
        metricsNode.append(qcmTrackingCard);
        renderOdsIndicators();

        if (dashboardMode === 'admin') {
            metricsNode.append(node('h3', 'og-dashboard-metrics-heading og-dashboard-admin-actions-heading', 'ACTIONS RAPIDES'));
        }
        var assignCard = node('button', 'og-dashboard-metric og-dashboard-metric-action og-dashboard-admin-quick-action-card');
        assignCard.type = 'button';
        assignCard.append(node('span', 'og-dashboard-metric-label', 'RATTACHER UN CANDIDAT'));
        assignCard.append(node('strong', 'og-dashboard-metric-value', '+'));
        assignCard.append(node('small', '', dashboardMode === 'admin'
            ? 'Associer un candidat à une cohorte'
            : 'Associer à ma cohorte'));
        assignCard.addEventListener('click', openAssignCandidateDialog);
        metricsNode.append(assignCard);

        [
            { kind: 'retex', title: 'RETOUR D’EXPÉRIENCE OFFICIER GUIDE', subtitle: 'Analyser une situation et partager les enseignements', symbol: '↗' },
            { kind: 'signalement', title: 'SIGNALEMENT OFFICIER GUIDE', subtitle: 'Déclarer une difficulté et demander une intervention', symbol: '!' }
        ].forEach(function (definition) {
            var card = node('button', 'og-dashboard-metric og-dashboard-metric-action' + (dashboardMode === 'admin' ? ' og-dashboard-admin-quick-action-card' : ''));
            card.type = 'button';
            card.dataset.guideFeedback = definition.kind;
            card.append(node('span', 'og-dashboard-metric-label', definition.title));
            card.append(node('strong', 'og-dashboard-metric-value', definition.symbol));
            card.append(node('small', '', definition.subtitle));
            if (definition.kind === 'retex' && dashboardMode === 'admin') {
                card.style.position = 'relative';
                var retexBadge = node('span', 'og-dashboard-retex-badge', '0');
                retexBadge.hidden = true;
                retexBadge.setAttribute('role', 'status');
                retexBadge.setAttribute('aria-live', 'polite');
                retexBadge.style.cssText = 'position:absolute;top:9px;right:10px;min-width:24px;height:24px;padding:0 7px;border-radius:999px;background:#c93636;color:#fff;font-size:13px;font-weight:800;line-height:24px;text-align:center;box-sizing:border-box;box-shadow:0 0 0 2px rgba(255,255,255,.18)';
                card.append(retexBadge);
                refreshAdminRetexBadge(retexBadge);
                if (adminRetexRefreshTimer) clearInterval(adminRetexRefreshTimer);
                adminRetexRefreshTimer = setInterval(function () {
                    refreshAdminRetexBadge(retexBadge);
                }, 30000);
            }
            if (definition.kind === 'signalement' && dashboardMode === 'admin') {
                card.style.position = 'relative';
                var signalementBadge = node('span', 'og-dashboard-signalement-badge', '0');
                signalementBadge.hidden = true;
                signalementBadge.setAttribute('role', 'status');
                signalementBadge.setAttribute('aria-live', 'polite');
                signalementBadge.style.cssText = 'position:absolute;top:9px;right:10px;min-width:24px;height:24px;padding:0 7px;border-radius:999px;background:#c93636;color:#fff;font-size:13px;font-weight:800;line-height:24px;text-align:center;box-sizing:border-box;box-shadow:0 0 0 2px rgba(255,255,255,.18)';
                card.append(signalementBadge);
                refreshAdminSignalementBadge(signalementBadge);
                if (adminSignalementRefreshTimer) clearInterval(adminSignalementRefreshTimer);
                adminSignalementRefreshTimer = setInterval(function () {
                    refreshAdminSignalementBadge(signalementBadge);
                }, 30000);
            }
            card.addEventListener('click', function () {
                if (definition.kind === 'signalement' && dashboardMode === 'admin') openAdminSignalements();
                else if (definition.kind === 'retex' && dashboardMode === 'admin') openAdminRetex();
                else openGuideFeedback(definition.kind);
            });
            metricsNode.append(card);
        });
    }
    function openAdminSignalements() {
        var dialog = node('dialog', 'og-dashboard-feedback-dialog og-dashboard-admin-signalements-dialog');
        var shell = node('section', 'og-dashboard-feedback-shell og-dashboard-admin-signalements');
        var header = node('header', 'og-dashboard-feedback-header');
        var heading = node('div');
        heading.append(node('p', 'og-dashboard-kicker', 'ADMINISTRATION ANC'));
        heading.append(node('h2', '', 'Signalements — Officiers Guides, candidats et questions'));
        var close = node('button', 'og-dashboard-close', 'Fermer');
        close.type = 'button';
        close.addEventListener('click', function () { dialog.close(); });
        header.append(heading, close);
        var intro = node('p', 'og-dashboard-feedback-help', 'Vue centralisée des signalements des Officiers Guides, des candidats et des questions QCM-MAJOR. Ouvrez une fiche pour consulter son contenu, répondre et enregistrer son traitement.');
        var toolbar = node('div', 'og-dashboard-admin-signalements-toolbar');
        var origin = document.createElement('select');
        origin.setAttribute('aria-label', 'Filtrer par origine');
        [['all','Toutes les origines'],['guide','Officiers Guides'],['candidate','Candidats'],['questions','Questions QCM-MAJOR']].forEach(function (entry) {
            var option = node('option', '', entry[1]); option.value = entry[0]; origin.append(option);
        });
        var refresh = node('button', 'og-dashboard-close', 'Actualiser');
        refresh.type = 'button';
        toolbar.append(origin, refresh);
        var status = node('p', 'og-dashboard-feedback-status');
        status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
        var list = node('div', 'og-dashboard-admin-signalements-list');
        var records = [];
        var labels = {submitted:'Nouveau',pending:'À traiter',in_review:'En cours',action_required:'Action demandée',resolved:'Résolu',closed:'Clôturé'};
        function render() {
            list.replaceChildren();
            var visible = records.filter(function (record) { return origin.value === 'all' || record.origin === origin.value; });
            if (!visible.length) {
                list.append(node('p', 'og-dashboard-muted', records.length ? 'Aucun signalement pour cette origine.' : 'Aucun signalement enregistré.'));
                return;
            }
            visible.forEach(function (record) {
                var card = node('article', 'og-dashboard-admin-signalement-card');
                var top = node('div', 'og-dashboard-admin-signalement-top');
                var title = record.origin === 'guide' ? 'Officier Guide' : (record.origin === 'candidate' ? 'Candidat' : 'Question QCM-MAJOR');
                top.append(node('strong', '', title + ' · n°' + record.id));
                top.append(node('span', 'og-dashboard-admin-signalement-date', new Date(record.created_at).toLocaleString('fr-FR')));
                card.append(top);
                var identity = record.origin === 'guide' ? (record.guide_email || 'Officier Guide non identifié') : (record.origin === 'candidate' ? (record.candidate_email || 'Candidat non identifié') : ('Signalant : ' + (record.reporter_id || 'non identifié')));
                card.append(node('p', 'og-dashboard-admin-signalement-identity', identity));
                var priorityLabels = {low:'Faible',normal:'Normale',medium:'Normale',high:'Élevée',urgent:'Urgente'};
                var priority = priorityLabels[String(record.priority || '').toLowerCase()] || record.priority || 'Normale';
                card.append(node('p', 'og-dashboard-admin-signalement-meta', 'Priorité : ' + priority + ' · Statut : ' + (labels[record.status] || record.status || 'Nouveau')));
                var detail = node('dl', 'og-dashboard-admin-signalement-details');
                var values = record.origin === 'guide' ? (record.payload || {}) : (record.origin === 'candidate' ? {
                    'incident_type':record.incident_type, 'module_id':record.module_id, 'resource':record.resource, 'details':record.details
                } : {
                    'question_id':record.question_id, 'quiz_theme':record.quiz_theme, 'question_text':record.question_text,
                    'answers':record.answers, 'correct_answer_index':record.correct_answer_index, 'details':record.details
                });
                var fieldLabels = {
                    question_id:'Identifiant de la question', quiz_theme:'Thème QCM-MAJOR', question_text:'Question signalée',
                    answers:'Réponses proposées', correct_answer_index:'Index de la bonne réponse',
                    facts:'Faits constatés', actions:'Mesures déjà prises', request:'Intervention ou décision attendue',
                    category:'Catégorie', priority:'Priorité', occurred_at:'Date ou période des faits',
                    stakeholders:'Personnes ou services concernés', lessons:'Enseignements et bonnes pratiques',
                    improvements:'Améliorations proposées', situation:'Situation ou contexte',
                    problem:'Problématique rencontrée', incident_type:'Type de signalement',
                    module_id:'Module concerné', resource:'Ressource concernée', details:'Description'
                };
                var valueLabels = {
                    organisation:'Organisation / moyens', accompagnement:'Accompagnement', comportement:'Comportement / discipline',
                    travail_bm4:'Travail BM4', informatique:'Outil informatique', administration:'Administration / dossier',
                    relationnel:'Relationnel', confidentialite:'Sécurité / confidentialité', sensible:'Situation sensible',
                    autre:'Autre', low:'Faible', normal:'Normale', medium:'Normale', high:'Élevée', urgent:'Urgente'
                };
                Object.keys(values).forEach(function (key) {
                    var value = values[key];
                    if (value === null || value === undefined || String(value).trim() === '') return;
                    var label = fieldLabels[key] || key.replace(/_/g, ' ').replace(/^./, function (letter) { return letter.toUpperCase(); });
                    var displayValue = valueLabels[String(value).toLowerCase()] || (typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value));
                    detail.append(node('dt', '', label), node('dd', '', displayValue));
                });
                card.append(detail);
                var controls = node('div', 'og-dashboard-admin-signalement-controls');
                var statusSelect = document.createElement('select');
                statusSelect.setAttribute('aria-label', 'Statut du signalement');
                var statusOptions = record.origin === 'questions' ? [['pending','À traiter'],['resolved','Résolu']] : [['submitted','Nouveau'],['in_review','En cours'],['action_required','Action demandée'],['resolved','Résolu'],['closed','Clôturé']];
                statusOptions.forEach(function (entry) {
                    var option = node('option', '', entry[1]); option.value = entry[0]; statusSelect.append(option);
                });
                statusSelect.value = record.origin === 'questions' ? (record.status || 'pending') : (record.status === 'pending' ? 'submitted' : (record.status || 'submitted'));
                var response = document.createElement('textarea');
                response.rows = 3; response.maxLength = 3000;
                response.placeholder = 'Réponse / décision de l’administration';
                response.value = record.admin_response || '';
                var save = node('button', 'og-dashboard-close og-dashboard-assign-primary', 'Enregistrer le traitement');
                save.type = 'button';
                save.addEventListener('click', function () {
                    save.disabled = true;
                    status.textContent = 'Enregistrement du traitement…';
                    auth().jeton().then(function (jwt) {
                        var claims = decodeClaims(jwt);
                        var table = record.origin === 'guide' ? 'guide_signalements' : (record.origin === 'candidate' ? 'doctrine_signalements' : 'question_reports');
                        var id = encodeURIComponent(record.id);
                        return api(table + '?id=eq.' + id, {
                            method:'PATCH',
                            body:{
                                status:statusSelect.value,
                                admin_response:response.value.trim() || null,
                                processed_by:claims && claims.sub || null,
                                processed_at:new Date().toISOString()
                            },
                            prefer:'return=minimal'
                        });
                    }).then(function () {
                        record.status = statusSelect.value;
                        record.admin_response = response.value.trim();
                        status.textContent = 'Traitement enregistré pour le signalement n°' + record.id + '.';
                        render();
                    }).catch(function (error) {
                        status.textContent = error.message || 'Enregistrement impossible.';
                    }).finally(function () { save.disabled = false; });
                });
                controls.append(statusSelect, response, save);
                card.append(controls);
                if (record.admin_response) card.append(node('p', 'og-dashboard-feedback-response', 'Réponse enregistrée : ' + record.admin_response));
                list.append(card);
            });
        }
        function load() {
            refresh.disabled = true;
            status.textContent = 'Chargement des signalements…';
            list.replaceChildren();
            Promise.all([
                api('guide_signalements?select=id,guide_email,payload,priority,status,admin_response,created_at&order=created_at.desc&limit=200'),
                api('doctrine_signalements?select=id,candidate_email,incident_type,module_id,resource,details,priority,status,admin_response,created_at&order=created_at.desc&limit=200'),
                api('question_reports?select=id,question_id,question_text,answers,correct_answer_index,quiz_theme,details,reporter_id,status,admin_response,created_at&order=created_at.desc&limit=200')
            ]).then(function (results) {
                records = (Array.isArray(results[0]) ? results[0].map(function (row) { row.origin = 'guide'; return row; }) : [])
                    .concat(Array.isArray(results[1]) ? results[1].map(function (row) { row.origin = 'candidate'; return row; }) : [])
                    .concat(Array.isArray(results[2]) ? results[2].map(function (row) { row.origin = 'questions'; return row; }) : [])
                    .sort(function (a, b) { return new Date(b.created_at) - new Date(a.created_at); });
                status.textContent = records.length + ' signalement(s) — ' +
                    records.filter(function (row) { return !['resolved','closed'].includes(row.status); }).length + ' à suivre.';
                render();
            }).catch(function (error) {
                status.textContent = error.message || 'Chargement impossible. Vérifiez les droits et la migration Supabase.';
                list.replaceChildren(node('p', 'og-dashboard-feedback-status', 'Les trois sources de signalements n’ont pas pu être chargées.'));
            }).finally(function () { refresh.disabled = false; });
        }
        origin.addEventListener('change', render);
        refresh.addEventListener('click', load);
        shell.append(header, intro, toolbar, status, list);
        dialog.append(shell);
        root.append(dialog);
        dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); });
        dialog.addEventListener('close', function () { dialog.remove(); });
        dialog.showModal();
        load();
    }

    // Consultation du RETEX QCM-MAJOR : exclusivement réservée aux administrateurs.
    function openAdminRetex() {
        var dialog = node('dialog', 'og-dashboard-feedback-dialog og-dashboard-admin-retex-dialog');
        var shell = node('section', 'og-dashboard-feedback-shell');
        var header = node('header', 'og-dashboard-feedback-header');
        var heading = node('div');
        heading.append(node('p', 'og-dashboard-kicker', 'CONSULTATION ADMINISTRATEUR'));
        heading.append(node('h2', '', 'Consultation des RETEX'));
        var close = node('button', 'og-dashboard-close', 'Fermer');
        close.type = 'button';
        close.addEventListener('click', function () { dialog.close(); });
        header.append(heading, close);

        var tabs = node('div', 'og-admin-retex-tabs');
        var qcmTab = node('button', 'og-admin-retex-tab is-active', 'RETEX QCM-MAJOR');
        var guideTab = node('button', 'og-admin-retex-tab', 'RETEX Officier Guide OG');
        qcmTab.type = guideTab.type = 'button';
        qcmTab.setAttribute('aria-pressed', 'true');
        guideTab.setAttribute('aria-pressed', 'false');
        tabs.append(qcmTab, guideTab);

        var status = node('p', 'og-dashboard-feedback-status', 'Vérification des droits administrateur…');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        var meta = node('p', 'og-dashboard-muted');
        var charts = node('div', 'og-admin-retex-charts');
        var responses = node('section', 'og-admin-retex-responses');
        var responsesTitle = node('h3', '', 'Tous les retours enregistrés');
        var responseList = node('div', 'og-admin-retex-response-list');
        responses.append(responsesTitle, responseList);
        var actions = node('div', 'og-dashboard-ai-actions');
        var pdf = node('button', 'og-dashboard-close og-dashboard-assign-primary', 'Exporter la synthèse en PDF');
        pdf.type = 'button';
        pdf.disabled = true;
        actions.append(pdf);
        shell.append(header, tabs, status, meta, charts, responses, actions);
        dialog.append(shell);
        root.append(dialog);
        dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); });
        dialog.addEventListener('close', function () { dialog.remove(); });
        dialog.showModal();

        var sources = {
            qcm: {
                table: 'retex_responses',
                title: 'RETEX QCM-MAJOR',
                query: 'retex_responses?select=*&order=created_at.desc,id.desc&limit=2000',
                questions: [
                    ['specialty', 'Spécialité BM4'], ['themes', 'Zones les plus ciblées'],
                    ['navigation', 'Navigation dans la console'], ['design', 'Design visuel'],
                    ['best_mode', 'Mode de combat le plus utile'], ['scoring_opinion', 'Barème d’évaluation'],
                    ['used_report_form', 'Utilisation du signalement tactique'],
                    ['recommendation', 'Recommandation de l’application']
                ]
            },
            guide: {
                table: 'guide_retex_reports',
                title: 'RETEX des Officiers Guides — Suivi BM4',
                query: 'guide_retex_reports?select=id,user_id,guide_email,payload,priority,status,admin_response,created_at,updated_at&order=created_at.desc&limit=2000',
                questions: [
                    ['cohort', 'Cohorte suivie'], ['candidate_count', 'Nombre de candidats accompagnés'], ['period', 'Période du RETEX'],
                    ['ease', 'Q1 — Facilité d’utilisation de l’espace Officier Guide'],
                    ['access', 'Q2 — Accessibilité des fonctionnalités de suivi'],
                    ['features', 'Q3 — Fonctionnalités les plus utilisées'],
                    ['tracking', 'Q4 — Suivi de la progression individuelle'],
                    ['early_detection', 'Q5 — Repérage des candidats en difficulté'],
                    ['difficulties', 'Q6 — Difficultés rencontrées par les candidats'],
                    ['ai_help', 'Q7 — Utilité de l’assistance par IA'],
                    ['ai_relevance', 'Q8 — Pertinence des observations et axes IA'],
                    ['validation', 'Q9 — Pertinence de la validation finale Officier Guide'],
                    ['global', 'Q10 — Apport global de l’application à la mission'],
                    ['strength', 'Q11 — Principal point fort de l’application'],
                    ['anomalies', 'Q12 — Difficultés ou anomalies rencontrées'],
                    ['improvements', 'Q13 — Améliorations prioritaires souhaitées'],
                    ['recommendation', 'Q14 — Recommandations pour l’accompagnement BM4']
                ],
                chartQuestions: [
                    ['ease', 'Facilité d’utilisation'], ['access', 'Accessibilité des fonctionnalités'],
                    ['features', 'Fonctionnalités utilisées'], ['tracking', 'Suivi des candidats'],
                    ['early_detection', 'Repérage des difficultés'], ['difficulties', 'Difficultés des candidats'],
                    ['ai_help', 'Utilité de l’assistance IA'], ['ai_relevance', 'Pertinence des retours IA'],
                    ['validation', 'Validation Officier Guide'], ['global', 'Apport global de l’application']
                ],
                pdfChartQuestions: [
                    ['ease', 'Facilité d’utilisation'], ['tracking', 'Suivi des candidats'],
                    ['ai_help', 'Utilité de l’assistance IA'], ['validation', 'Validation Officier Guide'],
                    ['global', 'Apport global de l’application']
                ]
            }
        };
        var activeSource = 'qcm';
        var datasets = { qcm: null, guide: null };
        var currentRows = [];
        var readMap = Object.create(null);
        function readKey(sourceKey, id) { return sourceKey + ':' + String(id); }
        function refreshReadEntries() {
            return api('doctrine_retex_reads?select=source,retex_id&limit=10000').then(function (entries) {
                readMap = Object.create(null);
                (Array.isArray(entries) ? entries : []).forEach(function (entry) {
                    readMap[readKey(entry.source, entry.retex_id)] = true;
                });
            });
        }
        function markRetexRead(row, sourceKey, button, state) {
            // L'insertion est idempotente grâce à la clé admin/source/ID : plusieurs
            // actualisations ou détections de visibilité ne créent pas de doublons.
            // Le compteur est recalculé après chaque confirmation d'écriture.
            // Le statut lu reste isolé pour chaque source RETEX.
            var key = readKey(sourceKey, row.id);
            if (readMap[key]) return Promise.resolve();
            button.disabled = true;
            button.textContent = 'Enregistrement…';
            return api('doctrine_retex_reads?on_conflict=admin_id%2Csource%2Cretex_id', {
                method: 'POST',
                prefer: 'resolution=ignore-duplicates,return=minimal',
                body: { source: sourceKey, retex_id: String(row.id) }
            }).then(function () {
                readMap[key] = true;
                button.textContent = 'Lu';
                button.disabled = true;
                button.setAttribute('aria-label', 'RETEX marqué comme lu');
                if (state) state.textContent = 'Lu';
                var badge = root && root.querySelector('.og-dashboard-retex-badge');
                if (badge) refreshAdminRetexBadge(badge);
            }).catch(function (error) {
                button.disabled = false;
                button.textContent = 'Marquer comme lu';
                if (state) state.textContent = 'Échec de l’enregistrement : ' + error.message;
            });
        }
        function answer(row, field) {
            var value = activeSource === 'guide' ? (row.payload || {})[field] : row[field];
            return Array.isArray(value) ? value.filter(Boolean).join(', ') :
                (value === null || value === undefined || value === '' ? 'Non renseigné' : String(value));
        }
        function escapeHtml(value) {
            return String(value).replace(/[&<>"']/g, function (char) {
                return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char];
            });
        }
        function render() {
            var source = sources[activeSource];
            var questions = source.questions;
            currentRows = datasets[activeSource] || [];
            heading.querySelector('h2').textContent = source.title;
            charts.replaceChildren();
            var chartColors = ['#4f7052', '#c9a227', '#2876a8', '#a63d3d', '#8060a8', '#3d9b8d', '#e17b22', '#777777'];
            (activeSource === 'guide' ? sources.guide.chartQuestions : questions).forEach(function (question) {
                var counts = Object.create(null);
                currentRows.forEach(function (row) {
                    var value = activeSource === 'guide' ? (row.payload || {})[question[0]] : row[question[0]];
                    (Array.isArray(value) ? value : [value]).filter(function (entry) {
                        return entry !== null && entry !== undefined && entry !== '';
                    }).forEach(function (entry) {
                        var label = String(entry);
                        counts[label] = (counts[label] || 0) + 1;
                    });
                });
                var card = node('article', 'og-admin-retex-chart');
                card.append(node('h3', '', question[1]));
                var entries = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
                if (!entries.length) {
                    card.append(node('p', 'og-dashboard-muted', 'Aucune réponse.'));
                } else {
                    var total = entries.reduce(function (sum, label) { return sum + counts[label]; }, 0);
                    var angle = 0;
                    var stops = [];
                    entries.forEach(function (label, index) {
                        var next = angle + counts[label] / total * 360;
                        stops.push(chartColors[index % chartColors.length] + ' ' + angle.toFixed(2) + 'deg ' + next.toFixed(2) + 'deg');
                        angle = next;
                    });
                    var chartBody = node('div', 'og-admin-retex-chart-body');
                    var pie = node('span', 'og-admin-retex-pie');
                    pie.style.background = 'conic-gradient(' + stops.join(',') + ')';
                    pie.setAttribute('role', 'img');
                    pie.setAttribute('aria-label', 'Répartition des réponses pour ' + question[1]);
                    var legend = node('div', 'og-admin-retex-legend');
                    entries.forEach(function (label, index) {
                        var line = node('div', 'og-admin-retex-legend-row');
                        var swatch = node('span', 'og-admin-retex-swatch');
                        swatch.style.backgroundColor = chartColors[index % chartColors.length];
                        var percentage = Math.round(counts[label] / total * 100);
                        line.append(swatch, node('span', '', label + ' : ' + counts[label] + ' (' + percentage + ' %)'));
                        legend.append(line);
                    });
                    chartBody.append(pie, legend);
                    card.append(chartBody);
                }
                charts.append(card);
            });
            responseList.replaceChildren();
            currentRows.forEach(function (row, index) {
                var identity = activeSource === 'guide' ? (row.guide_email || 'Officier Guide non identifié') :
                    (row.pseudo || 'Anonyme') + (row.specialty ? ' (' + row.specialty + ')' : '');
                var item = node('article', 'og-admin-retex-response');
                item.append(node('h4', '', 'Retour ' + (index + 1) + ' — ' + identity));
                item.append(node('p', 'og-dashboard-muted', 'Transmis le ' +
                    (row.created_at ? new Date(row.created_at).toLocaleString('fr-FR') : 'Date inconnue')));
                var isRead = !!readMap[readKey(activeSource, row.id)];
                var readControls = node('div', 'og-admin-retex-read-controls');
                var readState = node('span', 'og-admin-retex-read-state', isRead ? 'Lu' : 'Non lu');
                var readButton = node('button', 'og-dashboard-ai-action og-admin-retex-read-button', isRead ? 'Lu' : 'Marquer comme lu');
                readButton.type = 'button';
                readButton.disabled = isRead;
                if (!isRead) readButton.addEventListener('click', function () { markRetexRead(row, activeSource, readButton, readState); });
                readControls.append(readState, readButton);
                item.append(readControls);
                item.classList.add(isRead ? 'is-read' : 'is-unread');
                var details = node('dl');
                questions.filter(function (question) {
                    if (activeSource === 'guide') {
                        return !sources.guide.chartQuestions.some(function (chartQuestion) {
                            return chartQuestion[0] === question[0];
                        });
                    }
                    return !['themes', 'navigation', 'design', 'best_mode', 'scoring_opinion',
                        'used_report_form', 'recommendation'].includes(question[0]);
                }).forEach(function (question) {
                    details.append(node('dt', '', question[1]), node('dd', '', answer(row, question[0])));
                });
                if (activeSource === 'guide') {
                    details.append(node('dt', '', 'Statut de traitement'), node('dd', '', answer(row, 'status')));
                    details.append(node('dt', '', 'Réponse de l’administration'), node('dd', '', answer(row, 'admin_response')));
                } else {
                    details.append(node('dt', '', 'Commentaire libre'), node('dd', '', answer(row, 'comment')));
                }
                item.append(details);
                responseList.append(item);
                // Un RETEX devient lu lorsqu'il entre réellement dans la zone visible.
                if (!isRead && typeof window.IntersectionObserver === 'function') {
                    // Capturer la source de cette ligne : un changement d'onglet ne doit
                    // jamais enregistrer un RETEX dans la mauvaise catégorie.
                    (function (observedRow, observedSource, observedButton, observedState, observedItem) {
                        var readObserver = new IntersectionObserver(function (entries) {
                            entries.forEach(function (entry) {
                                if (!entry.isIntersecting || entry.intersectionRatio < 0.1) return;
                                readObserver.unobserve(entry.target);
                                markRetexRead(observedRow, observedSource, observedButton, observedState);
                            });
                        }, { threshold: 0.1 });
                        readObserver.observe(observedItem);
                        dialog.addEventListener('close', function () { readObserver.disconnect(); }, { once: true });
                    })(row, activeSource, readButton, readState, item);
                }
            });
            var dates = currentRows.map(function (row) { return Date.parse(row.created_at); }).filter(Number.isFinite);
            meta.textContent = currentRows.length + ' RETEX enregistré(s).' +
                (currentRows.length && dates.length ? ' Période : ' + new Date(Math.min.apply(null, dates)).toLocaleDateString('fr-FR') +
                    ' au ' + new Date(Math.max.apply(null, dates)).toLocaleDateString('fr-FR') : '');
            pdf.disabled = !currentRows.length;
            responsesTitle.textContent = 'Tous les retours enregistrés (' + currentRows.length + ')';
        }
        function load(sourceKey) {
            activeSource = sourceKey;
            qcmTab.classList.toggle('is-active', sourceKey === 'qcm');
            guideTab.classList.toggle('is-active', sourceKey === 'guide');
            qcmTab.setAttribute('aria-pressed', String(sourceKey === 'qcm'));
            guideTab.setAttribute('aria-pressed', String(sourceKey === 'guide'));
            status.textContent = 'Vérification des droits administrateur…';
            responses.hidden = false;
            charts.replaceChildren();
            responseList.replaceChildren();
            pdf.disabled = true;
            if (datasets[sourceKey]) {
                render();
                status.textContent = '';
                return;
            }
            adminAccess().then(function (allowed) {
                if (!allowed || dashboardMode !== 'admin') throw new Error('Une session administrateur est requise.');
                // Chaque table est interrogée uniquement après validation explicite du rôle administrateur.
                return Promise.all([api(sources[sourceKey].query), refreshReadEntries()]);
            }).then(function (results) {
                var data = results[0];
                if (!Array.isArray(data)) throw new Error('Réponse RETEX invalide.');
                datasets[sourceKey] = data;
                if (activeSource === sourceKey) {
                    render();
                    status.textContent = '';
                }
            }).catch(function (error) {
                if (activeSource !== sourceKey) return;
                status.textContent = 'Consultation ' + sources[sourceKey].title + ' refusée ou indisponible : ' +
                    (error.message || 'erreur inconnue');
                charts.replaceChildren();
                responses.hidden = true;
            });
        }
        function exportPdf() {
            if (!currentRows.length) return;
            var printable = window.open('', '_blank');
            if (!printable) { status.textContent = 'Autorisez les fenêtres contextuelles pour exporter le PDF.'; return; }
            var report = printable.document;
            var chartColors = ['#4f7052', '#c9a227', '#2876a8', '#a63d3d', '#8060a8', '#3d9b8d', '#e17b22', '#777777'];
            var isQcm = activeSource === 'qcm';
            var questions = sources[activeSource].questions;
            function rawValue(row, field) {
                return activeSource === 'guide' ? (row.payload || {})[field] : row[field];
            }
            function displayValue(row, field) {
                var value = rawValue(row, field);
                return Array.isArray(value) ? value.filter(Boolean).join(', ') :
                    (value === null || value === undefined || value === '' ? 'Non renseigné' : String(value));
            }
            function makeChart(question) {
                var counts = Object.create(null);
                currentRows.forEach(function (row) {
                    var value = rawValue(row, question[0]);
                    (Array.isArray(value) ? value : [value]).filter(function (entry) {
                        return entry !== null && entry !== undefined && entry !== '';
                    }).forEach(function (entry) {
                        var label = String(entry);
                        counts[label] = (counts[label] || 0) + 1;
                    });
                });
                var entries = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
                if (!entries.length) return '<section class="chart"><h2>' + escapeHtml(question[1]) + '</h2><p>Aucune réponse renseignée.</p></section>';
                var total = entries.reduce(function (sum, label) { return sum + counts[label]; }, 0);
                var angle = 0;
                var stops = [];
                entries.forEach(function (label, index) {
                    var next = angle + counts[label] / total * 360;
                    stops.push(chartColors[index % chartColors.length] + ' ' + angle.toFixed(2) + 'deg ' + next.toFixed(2) + 'deg');
                    angle = next;
                });
                var legend = entries.map(function (label, index) {
                    return '<li><i style="background:' + chartColors[index % chartColors.length] + '"></i><span>' +
                        escapeHtml(label) + ' : ' + counts[label] + ' (' + Math.round(counts[label] / total * 100) + ' %)</span></li>';
                }).join('');
                // SVG plutôt qu'un simple fond CSS : les camemberts restent visibles dans l'aperçu et à l'impression PDF.
                var pieParts = [];
                if (entries.length === 1) {
                    pieParts.push('<circle cx="50" cy="50" r="48" fill="' + chartColors[0] + '"/>');
                } else {
                    var startAngle = -Math.PI / 2;
                    entries.forEach(function (label, index) {
                        var slice = counts[label] / total * Math.PI * 2;
                        var endAngle = startAngle + slice;
                        var x1 = 50 + 48 * Math.cos(startAngle);
                        var y1 = 50 + 48 * Math.sin(startAngle);
                        var x2 = 50 + 48 * Math.cos(endAngle);
                        var y2 = 50 + 48 * Math.sin(endAngle);
                        var largeArc = slice > Math.PI ? 1 : 0;
                        var path = 'M 50 50 L ' + x1.toFixed(3) + ' ' + y1.toFixed(3) +
                            ' A 48 48 0 ' + largeArc + ' 1 ' + x2.toFixed(3) + ' ' + y2.toFixed(3) + ' Z';
                        pieParts.push('<path d="' + path + '" fill="' + chartColors[index % chartColors.length] + '"/>');
                        startAngle = endAngle;
                    });
                }
                var pieSvg = '<svg class="pie-svg" viewBox="0 0 100 100" role="img" aria-label="Camembert : ' +
                    escapeHtml(question[1]) + '" xmlns="http://www.w3.org/2000/svg">' + pieParts.join('') + '</svg>';
                return '<section class="chart"><h2>' + escapeHtml(question[1]) + '</h2><div class="chart-content">' +
                    pieSvg + '<ul>' + legend + '</ul></div></section>';
            }
            var dates = currentRows.map(function (row) { return Date.parse(row.created_at); }).filter(Number.isFinite);
            var period = dates.length ? new Date(Math.min.apply(null, dates)).toLocaleDateString('fr-FR') +
                ' au ' + new Date(Math.max.apply(null, dates)).toLocaleDateString('fr-FR') : 'Période non renseignée';
            var edited = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
            var title = isQcm ? 'RETEX QCM-MAJOR.fr' : 'RETEX des Officiers Guides OG';
            var subtitle = isQcm ? 'Synthèse pour le commandement' : 'Synthèse des retours Officiers Guides';
            function commentsSection() {
                if (isQcm) {
                    var comments = currentRows.map(function (row) { return row.comment; })
                        .filter(function (value) { return value !== null && value !== undefined && String(value).trim(); });
                    return '<section class="comments"><h2>Commentaires libres</h2>' +
                        (comments.length ? comments.map(function (comment) { return '<p>' + escapeHtml(comment) + '</p>'; }).join('') :
                            '<p>Aucun commentaire libre.</p>') + '</section>';
                }
                return '<section class="comments"><h2>Retours détaillés des Officiers Guides</h2>' +
                    currentRows.map(function (row, index) {
                        var identity = row.guide_email || 'Officier Guide non identifié';
                        var fields = questions.filter(function (question) {
                            if (question[0] === 'priority') return false;
                            return !sources.guide.chartQuestions.some(function (chartQuestion) {
                                return chartQuestion[0] === question[0];
                            });
                        }).map(function (question) {
                                return '<div class="detail"><strong>' + escapeHtml(question[1]) + '</strong><p>' +
                                    escapeHtml(displayValue(row, question[0])) + '</p></div>';
                            }).join('');
                        return '<article class="og-entry"><h3>Retour ' + (index + 1) + ' — ' + escapeHtml(identity) +
                            '</h3><p class="date">Transmis le ' + escapeHtml(row.created_at ?
                                new Date(row.created_at).toLocaleDateString('fr-FR') : 'Date inconnue') +
                            ' · Priorité : ' + escapeHtml(displayValue(row, 'priority')) +
                            ' · Statut : ' + escapeHtml(displayValue(row, 'status')) + '</p>' + fields +
                            '<div class="detail"><strong>Réponse de l’administration</strong><p>' +
                            escapeHtml(displayValue(row, 'admin_response')) + '</p></div></article>';
                    }).join('') + '</section>';
            }
            report.open();
            report.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>' + escapeHtml(title) +
                '</title><style>' +
                '@page{size:A4;margin:15mm 15mm 14mm}*{box-sizing:border-box}body{font:9.5pt Arial,sans-serif;color:#111;margin:0}' +
                '.page{position:relative;min-height:267mm;page-break-after:always}.page:last-child{page-break-after:auto}' +
                'header{padding:0 0 5mm}h1{font-size:20pt;margin:0 0 2mm;font-weight:700}header .subtitle{font-size:12pt;margin:0 0 3mm}' +
                'header .meta{font-size:9pt;margin:0 0 4mm;line-height:1.35}.chart{margin:0 0 4.5mm;break-inside:avoid}' +
                '.chart h2,.comments h2{font-size:11pt;margin:0 0 2mm;padding:0 0 1.5mm;border-bottom:1px solid #c9c9c9}' +
                '.chart-content{display:flex;align-items:flex-start;gap:7mm;min-height:34mm;padding:0 0 1mm}' +
                '.pie-svg{display:block;width:32mm;height:32mm;min-width:32mm;margin:0;overflow:visible}' +
                'svg,path,circle{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
                'body{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
                '.chart ul{list-style:none;margin:0;padding:1mm 0 0;flex:1}.chart li{display:flex;align-items:flex-start;gap:2mm;margin:0 0 1.1mm;font-size:9pt;line-height:1.2}' +
                '.chart li i{display:block;width:3mm;height:3mm;min-width:3mm;margin-top:.4mm}' +
                '.comments{margin-top:3mm}.comments>p{font-size:9pt;line-height:1.35;margin:0 3mm 3mm;white-space:pre-wrap}' +
                '.og-entry{margin:0 0 5mm;break-inside:avoid}.og-entry h3{font-size:10pt;margin:0 0 1mm}.date{font-size:8pt;color:#444;margin:0 0 2mm}' +
                '.detail{margin:0 0 2mm;break-inside:avoid}.detail strong{font-size:8.5pt}.detail p{font-size:9pt;line-height:1.3;margin:1mm 0 0;white-space:pre-wrap}' +
                '.page-number{position:absolute;right:0;bottom:-7mm;font-size:8pt}' +
                '</style></head><body>');
            if (isQcm) {
                report.write('<div class="page"><header><h1>' + escapeHtml(title) + '</h1><p class="subtitle">' + escapeHtml(subtitle) +
                    '</p><p class="meta">' + currentRows.length + ' retour(s) analysé(s) - édité le ' + escapeHtml(edited) +
                    ' - période du ' + escapeHtml(period) + '</p></header>' + questions.slice(0, 5).map(makeChart).join('') +
                    '<span class="page-number">Page 1 / 2</span></div><div class="page"><header><h1>' +
                    escapeHtml(title) + '</h1><p class="subtitle">' + escapeHtml(subtitle) + '</p></header>' +
                    questions.slice(5).map(makeChart).join('') + commentsSection() +
                    '<span class="page-number">Page 2 / 2</span></div>');
            } else {
                report.write('<div class="page"><header><h1>' + escapeHtml(title) + '</h1><p class="subtitle">' + escapeHtml(subtitle) +
                    '</p><p class="meta">' + currentRows.length + ' retour(s) analysé(s) - édité le ' + escapeHtml(edited) +
                    ' - période du ' + escapeHtml(period) + '</p></header>' +
                    sources.guide.pdfChartQuestions.map(makeChart).join('') +
                    '<span class="page-number">Page 1 / 2</span></div><div class="page"><header><h1>' +
                    escapeHtml(title) + '</h1><p class="subtitle">' + escapeHtml(subtitle) +
                    '</p><p class="meta">' + currentRows.length + ' retour(s) analysé(s)</p></header>' + commentsSection() +
                    '<span class="page-number">Page 2 / 2</span></div>');
            }
            report.write('</body></html>');
            report.close();
            printable.focus();
            printable.print();
        }
        qcmTab.addEventListener('click', function () { load('qcm'); });
        guideTab.addEventListener('click', function () { load('guide'); });
        pdf.addEventListener('click', exportPdf);
        load('qcm');
    }

    function guideFeedbackDialog(kind) {
        var isRetex = kind === 'retex';
        var table = isRetex ? 'guide_retex_reports' : 'guide_signalements';
        var title = isRetex ? 'Fiche RETEX — Officier Guide' : 'Fiche de signalement — Officier Guide';
        var dialog = node('dialog', 'og-dashboard-feedback-dialog');
        var shell = node('section', 'og-dashboard-feedback-shell');
        var header = node('header', 'og-dashboard-feedback-header');
        var heading = node('div');
        heading.append(node('p', 'og-dashboard-kicker', 'ESPACE OFFICIER GUIDE'));
        heading.append(node('h2', '', title));
        var closeButton = node('button', 'og-dashboard-close', 'Fermer');
        closeButton.type = 'button';
        closeButton.addEventListener('click', function () { dialog.close(); dialog.remove(); });
        header.append(heading, closeButton);
        var intro = node('p', 'og-dashboard-feedback-help', isRetex
            ? 'Décrivez une situation rencontrée dans votre mission de guide, les faits observés, les enseignements tirés et les améliorations proposées.'
            : 'Décrivez factuellement une difficulté nécessitant une attention, une décision ou une intervention. En cas d’urgence, utilisez également les voies hiérarchiques adaptées.');
        var form = node('form', 'og-dashboard-feedback-form');
        function field(labelText, name, type, options) {
            var label = node('label', 'og-dashboard-feedback-field', labelText);
            var input;
            if (type === 'select' || type === 'multiselect') {
                input = document.createElement('select');
                if (type === 'multiselect') { input.multiple = true; input.size = Math.min(5, (options || []).length); }
                (options || []).forEach(function (option) {
                    var item = node('option', '', option[1]); item.value = option[0]; input.append(item);
                });
            } else if (type === 'textarea') {
                input = document.createElement('textarea'); input.rows = 3;
            } else {
                input = document.createElement('input'); input.type = type || 'text';
            }
            input.name = name; input.required = false;
            label.append(input); form.append(label);
            return input;
        }
        if (isRetex) {
            intro.textContent = 'Ce retour d’expérience porte sur l’utilisation de DOCTRINE pour accompagner les candidats BM4. Répondez à partir de votre pratique réelle ; vos observations permettront d’améliorer le suivi et les outils.';
            form.append(node('h3', 'og-dashboard-feedback-section-title', 'Identification du suivi'));
            field('Cohorte suivie', 'cohort', 'text');
            field('Nombre de candidats accompagnés', 'candidate_count', 'select', [
                ['', '— Choisir —'], ['1 candidat', '1 candidat'], ['2 à 5 candidats', '2 à 5 candidats'],
                ['6 à 10 candidats', '6 à 10 candidats'], ['Plus de 10 candidats', 'Plus de 10 candidats']
            ]);
            field('Période du RETEX', 'period', 'text');
            form.append(node('h3', 'og-dashboard-feedback-section-title', 'Utilisation de l’application'));
            field('Q1. Comment évaluez-vous la facilité d’utilisation de l’espace Officier Guide ?', 'ease', 'select', [
                ['', '— Choisir —'], ['Très facile', 'Très facile'], ['Facile', 'Facile'],
                ['Moyennement facile', 'Moyennement facile'], ['Difficile', 'Difficile'], ['Très difficile', 'Très difficile']
            ]);
            field('Q2. Les fonctionnalités nécessaires au suivi sont-elles facilement accessibles ?', 'access', 'select', [
                ['', '— Choisir —'], ['Oui, toutes', 'Oui, toutes'], ['La plupart', 'La plupart'],
                ['Quelques-unes seulement', 'Quelques-unes seulement'], ['Non', 'Non']
            ]);
            field('Q3. Quelles fonctionnalités utilisez-vous le plus souvent ? (sélection multiple)', 'features', 'multiselect', [
                ['Suivi QCM-MAJOR', 'Suivi QCM-MAJOR'], ['Progression des candidats', 'Progression des candidats'],
                ['Consultation des fiches déposées', 'Consultation des fiches déposées'],
                ['Correction assistée par IA', 'Correction assistée par IA'],
                ['Validation des fiches proposition et oral', 'Validation des fiches proposition et oral'],
                ['Bibliothèque cours et exercices', 'Bibliothèque cours et exercices'],
                ['RETEX et signalements', 'RETEX et signalements']
            ]);
            form.append(node('h3', 'og-dashboard-feedback-section-title', 'Accompagnement des candidats BM4'));
            field('Q4. L’application permet-elle de suivre efficacement la progression individuelle ?', 'tracking', 'select', [
                ['', '— Choisir —'], ['Oui, pleinement', 'Oui, pleinement'], ['Oui, partiellement', 'Oui, partiellement'],
                ['Difficilement', 'Difficilement'], ['Non', 'Non']
            ]);
            field('Q5. Les indicateurs permettent-ils d’identifier rapidement les candidats en difficulté ?', 'early_detection', 'select', [
                ['', '— Choisir —'], ['Toujours', 'Toujours'], ['Souvent', 'Souvent'], ['Parfois', 'Parfois'], ['Jamais', 'Jamais']
            ]);
            field('Q6. Quelles difficultés rencontrez-vous chez les candidats ? (sélection multiple)', 'difficulties', 'multiselect', [
                ['Connexion ou accès', 'Connexion ou accès'], ['Trouver les cours et exercices', 'Trouver les cours et exercices'],
                ['Comprendre les consignes', 'Comprendre les consignes'], ['Résultats insuffisants aux QCM', 'Résultats insuffisants aux QCM'],
                ['Rédaction de la fiche de proposition', 'Rédaction de la fiche de proposition'],
                ['Préparation de la fiche support oral', 'Préparation de la fiche support oral'],
                ['Manque d’assiduité ou de régularité', 'Manque d’assiduité ou de régularité'],
                ['Aucun problème particulier', 'Aucun problème particulier'], ['Autre', 'Autre']
            ]);
            form.append(node('h3', 'og-dashboard-feedback-section-title', 'Correction et évaluation'));
            field('Q7. L’assistance par IA est-elle utile pour corriger les fiches ?', 'ai_help', 'select', [
                ['', '— Choisir —'], ['Très utile', 'Très utile'], ['Utile', 'Utile'],
                ['Peu utile', 'Peu utile'], ['Inutile', 'Inutile'], ['Non utilisée', 'Non utilisée']
            ]);
            field('Q8. Les observations et axes d’amélioration de l’IA sont-ils pertinents ?', 'ai_relevance', 'select', [
                ['', '— Choisir —'], ['Oui, tout à fait', 'Oui, tout à fait'], ['Oui, en partie', 'Oui, en partie'],
                ['Peu pertinents', 'Peu pertinents'], ['Pas pertinents', 'Pas pertinents'], ['Sans objet', 'Sans objet']
            ]);
            field('Q9. La validation finale par l’Officier Guide vous paraît-elle adaptée ?', 'validation', 'select', [
                ['', '— Choisir —'], ['Tout à fait', 'Tout à fait'], ['Oui, avec quelques ajustements', 'Oui, avec quelques ajustements'],
                ['Non', 'Non']
            ]);
            form.append(node('h3', 'og-dashboard-feedback-section-title', 'Bilan et propositions'));
            field('Q10. Globalement, l’application facilite-t-elle votre mission ?', 'global', 'select', [
                ['', '— Choisir —'], ['Très largement', 'Très largement'], ['Oui, dans l’ensemble', 'Oui, dans l’ensemble'],
                ['Partiellement', 'Partiellement'], ['Peu', 'Peu'], ['Pas du tout', 'Pas du tout']
            ]);
            field('Q11. Quel est le principal point fort de l’application ?', 'strength', 'textarea');
            field('Q12. Quelles difficultés ou anomalies avez-vous rencontrées ?', 'anomalies', 'textarea');
            field('Q13. Quelles améliorations vous semblent prioritaires ?', 'improvements', 'textarea');
            field('Q14. Quelle recommandation feriez-vous pour améliorer l’accompagnement BM4 ?', 'recommendation', 'textarea');
            field('Priorité du retour', 'priority', 'select', [['low','Faible'],['normal','Normale'],['high','Élevée']]);
        } else {
            field('Catégorie du signalement', 'category', 'select', [
                ['', '— Choisir —'], ['accompagnement','Accompagnement'], ['comportement','Comportement / discipline'],
                ['travail_bm4','Travail BM4'], ['organisation','Organisation / moyens'], ['informatique','Outil informatique'],
                ['administration','Administration / dossier'], ['relationnel','Relationnel'], ['confidentialite','Sécurité / confidentialité'],
                ['sensible','Situation sensible'], ['autre','Autre']
            ]);
            field('Date ou période des faits', 'occurred_at', 'text');
            field('Description factuelle et chronologique', 'facts', 'textarea');
            field('Personnes ou services concernés (sans données sensibles inutiles)', 'stakeholders', 'textarea');
            field('Mesures déjà prises', 'actions', 'textarea');
            field('Intervention ou décision attendue', 'request', 'textarea');
            field('Priorité', 'priority', 'select', [['low','Niveau 1 — Information'],['normal','Niveau 2 — Suivi'],['high','Niveau 3 — Intervention'],['urgent','Niveau 4 — Urgent']]);
        }
        var status = node('p', 'og-dashboard-feedback-status');
        status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
        var submit = node('button', 'og-dashboard-close og-dashboard-assign-primary', 'Enregistrer et transmettre');
        submit.type = 'submit';
        form.append(status, submit);
        var history = node('section', 'og-dashboard-feedback-history');
        history.append(node('h3', '', 'Mon historique'));
        history.append(node('p', 'og-dashboard-muted', 'Chargement de votre historique…'));
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            var payload = {};
            new FormData(form).forEach(function (value, key) {
                var cleanValue = String(value).trim();
                if (Object.prototype.hasOwnProperty.call(payload, key)) {
                    if (!Array.isArray(payload[key])) payload[key] = [payload[key]];
                    payload[key].push(cleanValue);
                } else {
                    payload[key] = cleanValue;
                }
            });
            var requiredKeys = isRetex ? ['ease','access','tracking','global'] : ['category','facts','request'];
            if (requiredKeys.some(function (key) { return !payload[key]; })) {
                status.textContent = isRetex
                    ? 'Renseignez les réponses aux questions 1, 2, 4 et 10 avant de transmettre.'
                    : 'Renseignez au minimum la catégorie, les faits et l’intervention attendue.';
                return;
            }
            var token;
            submit.disabled = true; status.textContent = 'Transmission en cours…';
            auth().jeton().then(function (jwt) {
                token = decodeClaims(jwt);
                if (!token || !token.sub) throw new Error('Session expirée.');
                return api(table, { method: 'POST', body: { user_id: token.sub, payload: payload, priority: payload.priority || 'normal' }, prefer: 'return=minimal' });
            }).then(function () {
                status.textContent = 'Fiche transmise. Elle figure maintenant dans votre historique.';
                form.reset(); chargerHistorique();
            }).catch(function (error) {
                status.textContent = error.message || 'Transmission impossible. Réessayez.';
            }).finally(function () { submit.disabled = false; });
        });
        function chargerHistorique() {
            api(table + '?select=id,payload,priority,status,admin_response,created_at,updated_at&order=created_at.desc&limit=100')
                .then(function (rows) {
                    history.replaceChildren(node('h3', '', 'Mon historique'));
                    if (!rows.length) { history.append(node('p','og-dashboard-muted','Aucune fiche transmise pour le moment.')); return; }
                    rows.forEach(function (row) {
                        var item = node('article','og-dashboard-feedback-history-item');
                        var labels = {submitted:'Transmis',in_review:'En cours d’examen',action_required:'Action demandée',resolved:'Résolu',closed:'Clôturé'};
                        item.append(node('div','og-dashboard-feedback-history-meta',new Date(row.created_at).toLocaleString('fr-FR')+' · '+(labels[row.status]||row.status)));
                        item.append(node('p','',Object.values(row.payload||{}).filter(Boolean).slice(0,3).join(' — ')));
                        if (row.admin_response) item.append(node('p','og-dashboard-feedback-response','Réponse administration : '+row.admin_response));
                        history.append(item);
                    });
                }).catch(function () {
                    history.replaceChildren(node('p','og-dashboard-feedback-status','Historique indisponible. Vérifiez que la migration Supabase a été appliquée.'));
                });
        }
        shell.append(header,intro,form,history); dialog.append(shell); root.append(dialog);
        dialog.addEventListener('click',function(event){if(event.target===dialog){dialog.close();dialog.remove();}});
        dialog.addEventListener('close',function(){dialog.remove();});
        dialog.showModal(); chargerHistorique();
    }
    function openGuideFeedback(kind) {
        if (kind !== 'retex' && kind !== 'signalement') return;
        guideFeedbackDialog(kind);
    }
    function openAssignCandidateDialog() {
        var isAdmin = dashboardMode === 'admin';
        var dialog = node('dialog', 'og-dashboard-assign-dialog');
        var form = node('form', 'og-dashboard-assign-form');
        form.method = 'dialog';
        var heading = node('div', 'og-dashboard-assign-heading');
        heading.append(node('p', 'og-dashboard-kicker', isAdmin ? 'AFFECTATION ADMINISTRATEUR' : 'AFFECTATION PAR CONCOURS'));
        heading.append(node('h3', '', 'Rattacher un candidat'));
        var closeButton = node('button', 'og-dashboard-close', 'Fermer');
        closeButton.type = 'button';
        closeButton.addEventListener('click', function () { dialog.close(); });
        var guideSelect = null;
        if (isAdmin) {
            var guideLabel = node('label', '', 'Officier Guide destinataire');
            guideSelect = node('select', 'og-dashboard-assign-input');
            guideSelect.required = true;
            var placeholder = node('option', '', 'Chargement des Officiers Guides…');
            placeholder.value = '';
            placeholder.disabled = true;
            placeholder.selected = true;
            guideSelect.append(placeholder);
            guideLabel.append(guideSelect);
            form.append(heading, closeButton, guideLabel);
        } else {
            var contestLabel = node('label', '', 'Concours du candidat');
            var contestSelect = node('select', 'og-dashboard-assign-input');
            ['BM4', 'ODS', 'EMIA'].forEach(function (contest) {
                var option = node('option', '', contest);
                option.value = contest;
                contestSelect.append(option);
            });
            contestLabel.append(contestSelect);
            form.append(heading, closeButton, contestLabel);
        }
        var label = node('label', '', 'Code candidat de 8 caractères (communiqué par le candidat)');
        var input = node('input', 'og-dashboard-assign-input');
        input.type = 'text';
        input.minLength = 8;
        input.maxLength = 8;
        input.pattern = '[A-HJ-NP-Za-hj-np-z2-9]{8}';
        input.placeholder = 'ABCD2345';
        input.autocomplete = 'off';
        input.autocapitalize = 'characters';
        input.spellcheck = false;
        input.required = true;
        label.append(input);
        var hint = node('p', 'og-dashboard-muted', isAdmin
            ? 'Choisissez la cohorte destinataire, puis saisissez le code transmis par le candidat.'
            : 'Saisissez le code transmis par le candidat, puis confirmez le rattachement.');
        var feedback = node('p', 'og-dashboard-assign-feedback');
        feedback.setAttribute('role', 'status');
        feedback.setAttribute('aria-live', 'polite');
        var actions = node('div', 'og-dashboard-assign-actions');
        var verify = node('button', 'og-dashboard-close og-dashboard-assign-primary', isAdmin ? 'Vérifier et rattacher' : 'Vérifier le code');
        verify.type = 'submit';
        if (isAdmin) verify.disabled = true;
        actions.append(verify);
        form.append(label, hint, feedback, actions);
        dialog.append(form);
        root.append(dialog);
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            var code = input.value.trim().toUpperCase();
            if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
                feedback.textContent = 'Le code doit comporter 8 caractères valides.';
                feedback.classList.add('is-error');
                return;
            }
            var selectedGuideId = isAdmin && guideSelect ? guideSelect.value : '';
            if (isAdmin && !selectedGuideId) {
                feedback.textContent = 'Sélectionnez un Officier Guide destinataire.';
                feedback.classList.add('is-error');
                return;
            }
            verify.disabled = true;
            feedback.classList.remove('is-error');
            feedback.textContent = isAdmin
                ? 'Vérification du code et rattachement à la cohorte sélectionnée…'
                : 'Vérification du code et rattachement…';
            var assignmentRequest = isAdmin
                ? api('rpc/admin_assign_candidate_by_code', {
                    method: 'POST',
                    body: { p_code: code, p_guide_id: selectedGuideId }
                })
                : api('rpc/assign_guide_candidate_by_code', {
                    method: 'POST',
                    body: { p_code: code, p_concours: contestSelect.value }
                });
            assignmentRequest.then(function (candidateId) {
                if (typeof candidateId !== 'string' ||
                    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidateId)) {
                    throw new Error('Le service de rattachement a retourné un identifiant candidat invalide.');
                }
                feedback.textContent = isAdmin
                    ? 'Candidat rattaché à la cohorte de l’Officier Guide sélectionné.'
                    : 'Candidat rattaché à votre cohorte.';
                dialog.close();
                load();
            }).catch(function (error) {
                feedback.textContent = error.message || 'Rattachement impossible.';
                feedback.classList.add('is-error');
                verify.disabled = false;
            });
        });
        dialog.addEventListener('close', function () { dialog.remove(); });
        dialog.showModal();
        if (isAdmin) {
            api('rpc/get_admin_assignable_guide_accounts', { method: 'POST', body: {} }).then(function (guides) {
                if (!Array.isArray(guides) || !guides.length) {
                    throw new Error('Aucun Officier Guide éligible n’est disponible.');
                }
                guideSelect.replaceChildren();
                var prompt = node('option', '', 'Sélectionner un Officier Guide…');
                prompt.value = '';
                prompt.disabled = true;
                prompt.selected = true;
                guideSelect.append(prompt);
                guides.forEach(function (guide) {
                    if (!guide || typeof guide.id !== 'string' || !guide.id) return;
                    var labelText = String(guide.display_name || guide.email || 'Officier Guide') +
                        (guide.email && guide.display_name ? ' — ' + guide.email : '');
                    var option = node('option', '', labelText);
                    option.value = guide.id;
                    guideSelect.append(option);
                });
                if (guideSelect.options.length <= 1) throw new Error('Aucun Officier Guide éligible n’est disponible.');
                verify.disabled = false;
                feedback.textContent = 'Sélectionnez l’Officier Guide qui recevra ce candidat.';
            }).catch(function (error) {
                feedback.textContent = error.message || 'Impossible de charger les Officiers Guides.';
                feedback.classList.add('is-error');
                verify.disabled = true;
            });
        } else {
            input.focus();
        }
    }
    function extractModuleProgressEvents(payload) {
        return (payload && Array.isArray(payload.candidates) ? payload.candidates : []).reduce(function (all, candidate) {
            var userId = candidate.candidate && candidate.candidate.id;
            var events = candidate.doctrine && Array.isArray(candidate.doctrine.progress_events)
                ? candidate.doctrine.progress_events : [];
            return all.concat(events.map(function (event) {
                return Object.assign({}, event, { user_id: userId });
            }));
        }, []);
    }
    var ODS_TRACKING_STAGES = [
        'Cadrage du parcours et des attendus',
        'Constitution / actualisation du dossier',
        'Préparation des épreuves écrites',
        'Préparation de l’entretien / de l’oral',
        'Préparation finale et retours'
    ];
    var ODS_PILLARS = [
        'Réalisations et résultats obtenus',
        'Résolution de problèmes',
        'Analyse et capacité de synthèse',
        'Commandement et leadership',
        'Travail en équipe et coopération',
        'Expertise professionnelle'
    ];
    function renderOdsCandidateTracking(candidate) {
        var data = candidate.odsTracking || {};
        var progress = data.progress && typeof data.progress === 'object' ? data.progress : {};
        var pillars = data.pillars && typeof data.pillars === 'object' ? data.pillars : {};
        var trackingCandidateId = String(candidate.candidate_id || candidate.user_id || candidate.id || (candidate.candidate && candidate.candidate.id) || 'candidate').replace(/[^a-zA-Z0-9_-]/g, '-');
        var section = node('div', 'og-ods-tracking');
        section.append(node('p', 'og-dashboard-muted',
            'Repères de suivi de l’Officier Guide, adaptables au parcours COA ou CTA. Ils ne remplacent pas le calendrier officiel du concours.'));
        section.append(node('h4', '', 'Étapes de préparation'));
        var stageRows = [];
        ODS_TRACKING_STAGES.forEach(function (label, index) {
            var key = 'stage_' + (index + 1);
            var row = node('label', 'og-ods-tracking-row');
            row.append(node('span', '', label));
            var select = node('select', 'og-ods-tracking-select');
            select.id = 'og-ods-tracking-stage-' + trackingCandidateId + '-' + (index + 1);
            select.name = 'ods_tracking_stage_' + trackingCandidateId + '_' + (index + 1);
            [['not_started','À engager'],['in_progress','En cours'],['done','Réalisé'],['blocked','À accompagner']].forEach(function (option) {
                var item = node('option', '', option[1]); item.value = option[0]; select.append(item);
            });
            select.value = progress[key] || 'not_started';
            stageRows.push({ key: key, input: select });
            row.append(select); section.append(row);
        });
        section.append(node('h4', '', 'Évaluation des six piliers'));
        section.append(node('p', 'og-dashboard-muted',
            'Positionnez chaque pilier à partir de faits observés. Le niveau est un repère de progression, pas une note de concours.'));
        var pillarRows = [];
        ODS_PILLARS.forEach(function (label, index) {
            var key = 'pillar_' + (index + 1);
            var saved = pillars[key] || {};
            var card = node('article', 'og-ods-pillar-card');
            card.append(node('strong', '', label));
            var level = node('select', 'og-ods-tracking-select');
            level.id = 'og-ods-tracking-pillar-' + trackingCandidateId + '-' + (index + 1);
            level.name = 'ods_tracking_pillar_' + trackingCandidateId + '_' + (index + 1);
            var levelLabel = node('label', 'og-dashboard-muted', 'Niveau');
            levelLabel.htmlFor = level.id;
            [['','Niveau à renseigner'],['1','À développer'],['2','En progression'],['3','Maîtrisé'],['4','Point d’appui']].forEach(function (option) {
                var item = node('option', '', option[1]); item.value = option[0]; level.append(item);
            });
            level.value = saved.level == null ? '' : String(saved.level);
            var notes = node('textarea', 'og-ods-pillar-notes');
            notes.id = 'og-ods-pillar-notes-' + trackingCandidateId + '-' + (index + 1);
            notes.name = 'ods_pillar_notes_' + trackingCandidateId + '_' + (index + 1);
            var notesLabel = node('label', 'og-dashboard-muted', 'Faits observés et axes de travail');
            notesLabel.htmlFor = notes.id;
            notes.rows = 2; notes.maxLength = 1200;
            notes.placeholder = 'Faits observés, exemples concrets et axe de travail…';
            notes.value = saved.notes || '';
            card.append(levelLabel, level, notesLabel, notes); section.append(card);
            pillarRows.push({ key: key, level: level, notes: notes });
        });
        var save = node('button', 'og-dashboard-save-oral', 'Enregistrer le suivi ODS');
        save.type = 'button';
        var feedback = node('span', 'og-dashboard-oral-feedback');
        var trackingAvailable = candidate.odsTrackingAvailable !== false;
        if (!trackingAvailable) {
            save.disabled = true;
            feedback.textContent = 'Chargement du suivi impossible. Actualisez la fiche avant toute modification pour éviter d’écraser des données existantes.';
            feedback.classList.add('is-error');
        }
        save.addEventListener('click', function () {
            var nextProgress = {};
            var nextPillars = {};
            stageRows.forEach(function (row) { nextProgress[row.key] = row.input.value; });
            pillarRows.forEach(function (row) {
                nextPillars[row.key] = { level: row.level.value || null, notes: row.notes.value.trim() };
            });
            save.disabled = true; save.textContent = 'Enregistrement…'; feedback.textContent = '';
            api('candidate_admission_tracking?on_conflict=candidate_id', {
                method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
                body: { candidate_id: candidate.candidate.id, ods_progress: nextProgress, ods_pillars: nextPillars }
            }).then(function () {
                candidate.odsTracking = { progress: nextProgress, pillars: nextPillars };
                feedback.textContent = 'Suivi ODS enregistré.';
                feedback.classList.remove('is-error');
            }).catch(function (error) {
                feedback.textContent = 'Enregistrement impossible : ' + error.message;
                feedback.classList.add('is-error');
            }).finally(function () { save.disabled = false; save.textContent = 'Enregistrer le suivi ODS'; });
        });
        section.append(save, feedback);
        return section;
    }
    function moduleState(candidate, moduleId) {
        if (!moduleEventsAvailable) return { label: 'Non vérifiable', className: 'is-unknown' };
        var events = candidate.doctrine && Array.isArray(candidate.doctrine.progress_events)
            ? candidate.doctrine.progress_events : [];
        if (events.some(function (event) {
            return String(event.module_id) === String(moduleId) && event.event_type === 'module_completed';
        })) return { label: 'Validé', className: 'is-ok' };
        if (events.some(function (event) {
            return String(event.module_id) === String(moduleId) && event.event_type === 'module_started';
        })) return { label: 'En cours', className: 'is-warning' };
        return { label: 'Non commencé', className: 'is-pending' };
    }
    function renderModuleProgress(candidate) {
        var section = node('details', 'og-dashboard-subaccordion og-dashboard-module-progress');
        section.dataset.candidateId = String(candidate.candidate && candidate.candidate.id || '');
        var summary = node('summary', '', 'Progression des modules 1 à 7');
        section.append(summary);
        var grid = node('div', 'og-dashboard-module-grid');
        for (var moduleId = 1; moduleId <= 7; moduleId++) {
            var status = moduleState(candidate, moduleId);
            var item = node('div', 'og-dashboard-module-item');
            item.dataset.moduleId = String(moduleId);
            item.append(node('strong', '', 'Module ' + moduleId));
            item.append(node('span', 'og-dashboard-pill ' + status.className, status.label));
            grid.append(item);
        }
        section.append(grid);
        return section;
    }
    function localDateTime(value) {
        if (!value) return '';
        var date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';
        return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    function renderOralTracking(candidate) {
        var data = candidate.admission || {};
        var section = node('section', 'og-dashboard-oral-tracking');
        section.append(node('h4', '', 'Suivi des oraux blancs'));
        var fields = node('div', 'og-dashboard-oral-fields');
        var doneLabel = node('label', '', 'Oraux blancs réalisés');
        var done = node('input', 'og-dashboard-oral-input');
        done.type = 'number'; done.min = '0'; done.max = '100'; done.step = '1';
        done.value = String(data.mock_orals_done == null ? 0 : data.mock_orals_done);
        doneLabel.append(done);
        var targetLabel = node('label', '', 'Objectif d’oraux blancs');
        var target = node('input', 'og-dashboard-oral-input');
        target.type = 'number'; target.min = '1'; target.max = '100'; target.step = '1';
        target.value = String(data.mock_orals_target == null ? 4 : data.mock_orals_target);
        targetLabel.append(target);
        var dateLabel = node('label', 'og-dashboard-oral-date-label', 'Date du prochain oral');
        var date = node('input', 'og-dashboard-oral-input');
        date.type = 'datetime-local';
        date.value = localDateTime(data.next_oral_date);
        dateLabel.append(date);
        fields.append(doneLabel, targetLabel, dateLabel);
        var save = node('button', 'og-dashboard-save-oral', 'Enregistrer le suivi');
        save.type = 'button';
        var feedback = node('span', 'og-dashboard-oral-feedback');
        save.addEventListener('click', function () {
            var completed = Number(done.value);
            var objective = Number(target.value);
            if (!Number.isInteger(completed) || completed < 0 || completed > 100 ||
                !Number.isInteger(objective) || objective < 1 || objective > 100) {
                feedback.textContent = 'Saisissez des nombres valides (0 à 100 et objectif de 1 à 100).';
                feedback.classList.add('is-error');
                return;
            }
            var nextDate = null;
            if (date.value) {
                var parsed = new Date(date.value);
                if (Number.isNaN(parsed.getTime())) {
                    feedback.textContent = 'La date du prochain oral est invalide.';
                    feedback.classList.add('is-error');
                    return;
                }
                nextDate = parsed.toISOString();
            }
            save.disabled = true;
            save.textContent = 'Enregistrement…';
            feedback.textContent = '';
            feedback.classList.remove('is-error');
            api('candidate_admission_tracking?on_conflict=candidate_id', {
                method: 'POST',
                prefer: 'resolution=merge-duplicates,return=minimal',
                body: {
                    candidate_id: candidate.candidate.id,
                    mock_orals_done: completed,
                    mock_orals_target: objective,
                    next_oral_date: nextDate
                }
            }).then(function () {
                candidate.admission = Object.assign({}, candidate.admission || {}, {
                    mock_orals_done: completed,
                    mock_orals_target: objective,
                    next_oral_date: nextDate
                });
                feedback.textContent = 'Suivi enregistré.';
                feedback.classList.remove('is-error');
            }).catch(function (error) {
                feedback.textContent = 'Enregistrement impossible : ' + error.message;
                feedback.classList.add('is-error');
            }).finally(function () {
                save.disabled = false;
                save.textContent = 'Enregistrer le suivi';
            });
        });
        section.append(fields, save, feedback);
        return section;
    }
    function renderCcpmTracking(candidate) {
        var data = candidate.admission || {};
        var section = node('section', 'og-dashboard-oral-tracking og-dashboard-ccpm-tracking');
        section.append(node('h4', '', 'Suivi du CCPM'));
        var fields = node('div', 'og-dashboard-oral-fields og-dashboard-ccpm-fields');
        var scoreLabel = node('label', '', 'Note CCPM / 20');
        var score = node('input', 'og-dashboard-oral-input');
        score.type = 'number'; score.min = '0'; score.max = '20'; score.step = '0.5';
        score.value = data.ccpm_score == null ? '' : String(data.ccpm_score);
        score.placeholder = 'Ex. : 17';
        scoreLabel.append(score);
        var notesLabel = node('label', 'og-dashboard-ccpm-notes-label', 'Notes de l’Officier Guide');
        var notes = node('textarea', 'og-dashboard-oral-input');
        notes.rows = 3; notes.value = data.guide_notes == null ? '' : String(data.guide_notes);
        notes.placeholder = 'Observations et axes de progression…';
        notesLabel.append(notes);
        var validatedLabel = node('label', 'og-dashboard-ccpm-validated-label', 'CCPM validé');
        var validated = node('input');
        validated.type = 'checkbox'; validated.checked = data.ccpm_validated === true || data.ccpm_validated === 'true';
        validatedLabel.append(validated);
        fields.append(scoreLabel, notesLabel, validatedLabel);
        var save = node('button', 'og-dashboard-save-oral', 'Enregistrer le CCPM');
        save.type = 'button';
        var feedback = node('span', 'og-dashboard-oral-feedback');
        save.addEventListener('click', function () {
            var rawScore = String(score.value || '').trim();
            var numericScore = rawScore === '' ? null : Number(rawScore);
            if (numericScore !== null && (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 20)) {
                feedback.textContent = 'La note CCPM doit être comprise entre 0 et 20.';
                feedback.classList.add('is-error');
                return;
            }
            save.disabled = true;
            save.textContent = 'Enregistrement…';
            feedback.textContent = '';
            feedback.classList.remove('is-error');
            api('candidate_admission_tracking?on_conflict=candidate_id', {
                method: 'POST',
                prefer: 'resolution=merge-duplicates,return=minimal',
                body: {
                    candidate_id: candidate.candidate.id,
                    ccpm_score: numericScore,
                    guide_notes: notes.value.trim() || null,
                    ccpm_validated: validated.checked
                }
            }).then(function () {
                candidate.admission = Object.assign({}, candidate.admission || {}, {
                    ccpm_score: numericScore,
                    guide_notes: notes.value.trim() || null,
                    ccpm_validated: validated.checked
                });
                feedback.textContent = 'Suivi CCPM enregistré.';
                feedback.classList.remove('is-error');
            }).catch(function (error) {
                feedback.textContent = 'Enregistrement impossible : ' + error.message;
                feedback.classList.add('is-error');
            }).finally(function () {
                save.disabled = false;
                save.textContent = 'Enregistrer le CCPM';
            });
        });
        section.append(fields, save, feedback);
        return section;
    }
    function reviewRubric(submission) {
        if (submission.submission_type === 'support_oral') return [
            { key: 'operatoire_forme', label: '1. Format opératoire, structuration, clarté, transitions & langue', max: 6, group: 'form' },
            { key: 'oral_introduction', label: '2. Introduction en cinq temps — tension', max: 4, group: 'content' },
            { key: 'oral_argumentaire', label: '3. Plaidoyer & argumentation ID1/ID2/ID3', max: 7, group: 'content' },
            { key: 'oral_conclusion', label: '4. Conclusion & ouverture', max: 3, group: 'content' }
        ];
        return [
            { key: 'form', label: '1. Forme, présentation, cadrage, expression écrite & posture', max: 6, group: 'form' },
            { key: 'introduction', label: '2. Introduction en entonnoir', max: 3, group: 'content' },
            { key: 'problematique_donnees', label: '3. Problématique, faits & critères de décision', max: 3, group: 'content' },
            { key: 'solutions', label: '4. Solutions réalisables', max: 4, group: 'content' },
            { key: 'avis_conclusion', label: '5. Avis du rédacteur, conclusion & suites à donner', max: 4, group: 'content' }
        ];
    }
    function relativeStorageUrl(signedUrl) {
        if (signedUrl.indexOf('http://') === 0 || signedUrl.indexOf('https://') === 0) return signedUrl;
        if (signedUrl.startsWith('/storage/v1/')) return new URL(signedUrl, auth().url).href;
        if (signedUrl.startsWith('/object/')) return new URL('/storage/v1' + signedUrl, auth().url).href;
        if (signedUrl.startsWith('object/')) return new URL('/storage/v1/' + signedUrl, auth().url).href;
        return new URL(signedUrl, auth().url).href;
    }
    async function downloadCandidateCv(candidate, cv, button) {
        if (!cv || !cv.storage_path) {
            setStatus('Aucun fichier n’est associé à ce document.', true);
            return;
        }
        var filename = String(cv.original_filename || 'document-candidat.pdf').replace(/[\\/\\\\]/g, '_');
        var originalLabel = button.textContent;
        button.disabled = true;
        button.textContent = 'Téléchargement…';
        try {
            var path = cv.storage_path.split('/').map(encodeURIComponent).join('/');
            var candidateId = String(candidate && candidate.candidate && candidate.candidate.id || cv.candidate_id || '');
            if (!candidateId) throw new Error('Identifiant du candidat manquant.');

            // URL signée Supabase : le bucket reste privé et Storage force le téléchargement.
            var signed = await storageApi('object/sign/doctrine-candidate-cv/' + path, {
                method: 'POST',
                body: { expiresIn: 300 }
            });
            var signedUrl = signed.signedURL || signed.signedUrl;
            if (!signedUrl) throw new Error('URL de téléchargement signée manquante dans la réponse Storage.');
            var downloadUrl = new URL(relativeStorageUrl(signedUrl));
            downloadUrl.searchParams.set('download', filename);

            // Enregistrer d'abord le téléchargement dans Supabase : une navigation
            // immédiate peut interrompre une requête réseau encore en attente.
            var trackingErrorMessage = '';
            try {
                await api('rpc/doctrine_mark_candidate_cv_downloaded', {
                    method: 'POST',
                    body: { p_candidate_id: candidateId, p_storage_path: cv.storage_path }
                });
                cv.downloaded_at = cv.downloaded_at || new Date().toISOString();
                cv.downloaded_by = cv.downloaded_by || 'guide';
                refreshCandidateCvBadges(candidateId);
            } catch (trackingError) {
                // Ne jamais masquer un refus Supabase : sans confirmation serveur,
                // le CV reste signalé comme non téléchargé.
                var trackingParts = [
                    trackingError.message || String(trackingError),
                    trackingError.code ? 'Code : ' + trackingError.code : '',
                    trackingError.details ? 'Détails : ' + trackingError.details : '',
                    trackingError.hint ? 'Indication : ' + trackingError.hint : '',
                    trackingError.status ? 'HTTP ' + trackingError.status : ''
                ].filter(Boolean);
                trackingErrorMessage = trackingParts.join(' — ');
                console.error('Suivi du téléchargement du CV refusé par Supabase.', trackingError);
                setStatus('Le fichier va être téléchargé, mais Supabase n’a pas confirmé le suivi. La pastille reste active. Erreur : ' + trackingErrorMessage, true);
            }

            // Le fichier reste récupérable même si le suivi échoue. La pastille
            // ne disparaît que lorsque le RPC Supabase a confirmé l'enregistrement.
            window.location.assign(downloadUrl.href);
            if (!trackingErrorMessage) {
                setStatus('Téléchargement du CV lancé et suivi confirmé par Supabase : ' + filename, false);
            }
        } catch (error) {
            setStatus('Téléchargement du document impossible : ' + (error.message || error), true);
        } finally {
            button.disabled = false;
            button.textContent = originalLabel;
        }
    }

    async function openCandidatePdf(candidate, submission, button) {
        if (!submission.storage_path) {
            setStatus('Aucun PDF n’est associé à cette fiche.', true);
            return;
        }
        var isOral = submission.submission_type === 'support_oral';
        var title = candidateName(candidate) + ' — ' +
            (isOral ? 'Fiche support oral' : 'Fiche de proposition') +
            ' — Dossier ' + submission.dossier;
        button.disabled = true;
        var originalLabel = button.textContent;
        button.textContent = 'Ouverture…';
        try {
            var path = submission.storage_path.split('/').map(encodeURIComponent).join('/');
            var signed = await storageApi('object/sign/candidate-fiches/' + path, {
                method: 'POST', body: { expiresIn: 300 }
            });
            var signedUrl = signed.signedURL || signed.signedUrl;
            if (!signedUrl) throw new Error('URL PDF signée manquante dans la réponse Storage.');
            var viewer = null;
            // La visionneuse doit être ouverte dans le document de plus haut niveau
            // pour passer devant le tableau de bord, même si celui-ci est intégré.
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
            await viewer.openSignedPdf(relativeStorageUrl(signedUrl), title, '8');
            setStatus('Fiche ouverte : ' + title, false);
        } catch (error) {
            setStatus('Ouverture du PDF impossible : ' + (error.message || error), true);
        } finally {
            button.disabled = false;
            button.textContent = originalLabel;
        }
    }
    function openDashboardReview(candidate, submission, runCorrection, triggerButton) {
        if (submission.rubricFeedbackLoaded !== true) {
            setStatus('Évaluation non modifiable : les observations BM4 n’ont pas été relues intégralement. Actualisez le tableau avant de réessayer.', true);
            return;
        }
        var dialog = document.getElementById('ogDashboardReviewDialog');
        if (!dialog) {
            dialog = node('dialog', 'og-dashboard-review-dialog');
            dialog.id = 'ogDashboardReviewDialog';
            document.body.append(dialog);
        }
        dialog.replaceChildren();
        var isOral = submission.submission_type === 'support_oral';
        var rubric = reviewRubric(submission);
        var review = (submission.reviews || [])[0] || {};
        var heading = node('div', 'og-dashboard-review-heading');
        var headingText = node('div');
        headingText.append(node('p', 'og-dashboard-review-kicker', 'ÉVALUATION BM4 · DOSSIER ' + submission.dossier));
        headingText.append(node('h2', '', (isOral ? 'Fiche support oral — ' : 'Fiche de proposition — ') + candidateName(candidate)));
        var closeButton = node('button', 'og-dashboard-review-close', 'Fermer');
        closeButton.type = 'button';
        closeButton.addEventListener('click', function () { dialog.close(); });
        heading.append(headingText, closeButton);
        var form = node('form', 'og-dashboard-review-form');
        var intro = node('p', 'og-dashboard-review-help',
            'Renseignez chaque critère sur son barème. La correction IA, lorsqu’elle est demandée, reste une proposition à vérifier et à valider par l’Officier Guide.');
        var aiPanel = node('section', 'og-dashboard-review-ai');
        aiPanel.hidden = true;
        var criteria = node('div', 'og-dashboard-review-criteria');
        rubric.forEach(function (criterion) {
            var label = node('label', 'og-dashboard-review-criterion');
            label.append(node('span', '', criterion.label + ' — /' + criterion.max));
            var input = node('input');
            input.type = 'number'; input.min = '0'; input.max = String(criterion.max);
            input.step = '0.01'; input.required = true;
            input.dataset.rubricScore = criterion.key;
            var saved = review.rubric_scores && review.rubric_scores[criterion.key];
            if (saved !== undefined && saved !== null && saved !== '') input.value = String(saved);
            label.append(input);
            var feedback = node('div', 'og-dashboard-review-criterion-feedback');
            var observation = node('textarea');
            observation.rows = 2; observation.maxLength = 500;
            observation.placeholder = criterion.group === 'form'
                ? 'Observation du critère Forme — obligatoire'
                : 'Observation du critère';
            observation.dataset.rubricObservation = criterion.key;
            observation.setAttribute('aria-label', criterion.group === 'form'
                ? 'Observation du critère Forme — obligatoire'
                : 'Observation — ' + criterion.label);
            observation.required = criterion.group === 'form';
            observation.value = String(review.rubric_observations && review.rubric_observations[criterion.key] || '');
            var evidence = node('textarea');
            evidence.rows = 2; evidence.maxLength = 300;
            evidence.placeholder = criterion.group === 'form'
                ? 'Indice documentaire du critère Forme — obligatoire (page, passage, référence)'
                : 'Indice documentaire vérifiable';
            evidence.dataset.rubricEvidence = criterion.key;
            evidence.setAttribute('aria-label', criterion.group === 'form'
                ? 'Indice documentaire du critère Forme — obligatoire'
                : 'Indice documentaire — ' + criterion.label);
            evidence.required = criterion.group === 'form';
            evidence.value = String(review.rubric_evidence && review.rubric_evidence[criterion.key] || '');
            feedback.append(observation, evidence);
            label.append(feedback);
            criteria.append(label);
        });
        var total = node('p', 'og-dashboard-review-total', 'Note calculée : à compléter / 20');
        var decisionLabel = node('label', 'og-dashboard-review-field', 'Décision');
        var decision = node('select');
        [['en_attente','À vérifier par l’Officier Guide'],['valide','Validé'],['a_reprendre','À reprendre']].forEach(function (option) {
            var item = node('option', '', option[1]); item.value = option[0]; decision.append(item);
        });
        decision.value = ['valide', 'a_reprendre', 'en_attente'].includes(review.status)
            ? review.status : 'en_attente';
        decisionLabel.append(decision);
        var formObservationLabel = node('label', 'og-dashboard-review-field', isOral ? 'Observation du critère Format opératoire — obligatoire' : 'Observation du critère Forme — obligatoire');
        var formObservation = node('textarea'); formObservation.rows = 3; formObservation.maxLength = 3000;
        formObservation.value = review.form_observations || '';
        formObservationLabel.append(formObservation);
        var formEvidenceLabel = node('label', 'og-dashboard-review-field', isOral ? 'Indice documentaire du critère Format opératoire' : 'Indice documentaire du critère Forme');
        var formEvidence = node('textarea'); formEvidence.rows = 2; formEvidence.maxLength = 1500;
        formEvidence.value = review.form_evidence || '';
        formEvidenceLabel.append(formEvidence);
        // Les champs Forme restent visibles pour relire et corriger les propositions de Gemini.
        var commentLabel = node('label', 'og-dashboard-review-field', 'Commentaires de l’Officier Guide');
        var comment = node('textarea'); comment.rows = 6; comment.maxLength = 4000;
        comment.value = review.comment || '';
        commentLabel.append(comment);
        var status = node('p', 'og-dashboard-review-status');
        status.setAttribute('role', 'status');
        var actions = node('div', 'og-dashboard-review-actions');
        var save = node('button', 'og-dashboard-ai-action is-primary', 'Enregistrer l’évaluation');
        save.type = 'submit';
        actions.append(save);
        form.append(intro, aiPanel, criteria, total, decisionLabel,
            formObservationLabel, formEvidenceLabel, commentLabel, status, actions);
        dialog.append(heading, form);
        function collectScores() {
            var scores = {};
            var formGrade = 0, contentGrade = 0, complete = true;
            rubric.forEach(function (criterion) {
                var input = criteria.querySelector('[data-rubric-score="' + criterion.key + '"]');
                var value = input.value === '' ? NaN : Number(input.value);
                if (!Number.isFinite(value) || value < 0 || value > criterion.max) complete = false;
                else {
                    scores[criterion.key] = Math.round(value * 100) / 100;
                    if (criterion.group === 'form') formGrade += value;
                    else contentGrade += value;
                }
            });
            var observations = {}, evidence = {};
            rubric.forEach(function (criterion) {
                var observation = criteria.querySelector('[data-rubric-observation="' + criterion.key + '"]');
                var proof = criteria.querySelector('[data-rubric-evidence="' + criterion.key + '"]');
                observations[criterion.key] = String(observation && observation.value || '').trim();
                evidence[criterion.key] = String(proof && proof.value || '').trim();
            });
            var firstCriterion = rubric.find(function (criterion) { return criterion.group === 'form'; });
            var formFeedbackComplete = Boolean(firstCriterion && observations[firstCriterion.key] && evidence[firstCriterion.key]);
            return { scores: scores, observations: observations, evidence: evidence,
                formGrade: formGrade, contentGrade: contentGrade,
                grade: Math.round((formGrade + contentGrade) * 100) / 100,
                complete: complete && formFeedbackComplete };
        }
        function updateTotal() {
            var totals = collectScores();
            total.textContent = totals.complete
                ? 'Note calculée : ' + totals.grade.toLocaleString('fr-FR') + ' / 20'
                : 'Note calculée : à compléter / 20';
        }
        criteria.addEventListener('input', updateTotal);
        updateTotal();
        function renderAiSuggestion(suggestion) {
            aiPanel.replaceChildren();
            aiPanel.hidden = false;
            aiPanel.append(node('h3', '', 'ÉVALUATION IA — ' + (isOral ? 'Fichette orale' : 'Fiche de proposition')));
            aiPanel.append(node('p', 'og-dashboard-review-warning',
                'Dossier ' + (submission.dossier || 'non renseigné') + ' · Candidat : ' + candidateName(candidate)));
            if (suggestion.preliminary_checks) {
                aiPanel.append(node('h4', '', 'Contrôles préalables et alertes à vérifier'));
                [
                    ['Anonymat', suggestion.preliminary_checks.anonymity],
                    ['Complétude', suggestion.preliminary_checks.completeness],
                    ['Similitudes et reprises', suggestion.preliminary_checks.similarity],
                    ['Autres alertes', suggestion.preliminary_checks.other_alerts]
                ].forEach(function (entry) {
                    var check = node('article', 'og-dashboard-review-ai-criterion');
                    check.append(node('strong', '', entry[0]), node('p', '', entry[1] || 'Non renseigné'));
                    aiPanel.append(check);
                });
            }
            if (Array.isArray(suggestion.reference_sources)) {
                aiPanel.append(node('h4', '', 'Références documentaires effectivement transmises à l’IA'));
                var referencesList = node('ul', 'og-dashboard-ai-reference-list');
                suggestion.reference_sources.forEach(function (reference) {
                    if (reference && reference.name) referencesList.append(node('li', '',
                        (reference.category ? reference.category + ' — ' : '') + reference.name));
                });
                aiPanel.append(referencesList);
            }
            if (!suggestion.readable) {
                aiPanel.append(node('p', '', 'Aucune note n’a été reprise : vérification manuelle nécessaire.'),
                    node('p', '', suggestion.limitations || 'Document incomplet ou illisible.'));
                return;
            }
            aiPanel.append(node('p', 'og-dashboard-review-warning',
                'Évaluation indicative générée par IA — validation finale réservée à l’Officier Guide.'));
            var currentWeight = isOral ? 0.3 : 0.7;
            var weightedGrade = otherGrade === null ? null :
                Math.round((totalGrade * currentWeight + otherGrade * (1 - currentWeight)) * 100) / 100;
            aiPanel.append(node('p', '', weightedGrade === null
                ? 'Synthèse pondérée : en attente de la note validée de l’autre fiche.'
                : 'Synthèse indicative croisée : moyenne pondérée ' + weightedGrade + ' / 20 (fiche de proposition 70 %, fiche support oral 30 % ; la validation finale appartient à l’Officier Guide).'));
            var displayCriteria = Array.isArray(suggestion.criteria) ? suggestion.criteria : [];
            displayCriteria.forEach(function (criterion) {
                var item = node('article', 'og-dashboard-review-ai-criterion');
                item.append(node('strong', '', criterion.label + ' — ' + criterion.grade + ' / ' + criterion.max_grade));
                [
                    ['Justification de la note', criterion.justification || criterion.observation],
                    ['Éléments précis de la fiche', criterion.evidence],
                ].forEach(function (entry) {
                    if (entry[1]) item.append(node('h5', '', entry[0]), node('p', '', entry[1]));
                });
                aiPanel.append(item);
            });
            aiPanel.append(node('p', '', 'Total proposé : ' + suggestion.total_grade + ' / 20 · Fiabilité : ' + (suggestion.confidence || 'non précisée')),
                node('h4', '', 'Points forts'), node('p', '', (suggestion.strengths || []).join(' · ') || 'Non précisés'),
                node('h4', '', 'Axes prioritaires'), node('p', '', (suggestion.improvements || []).join(' · ') || 'Non précisés'),
                node('h4', '', 'Synthèse'), node('p', '', suggestion.overall_comment || ''));
            if (isOral) aiPanel.append(node('h4', '', 'Comparaison avec la fiche écrite'),
                node('p', '', suggestion.anti_copy_analysis || 'Comparaison non renseignée.'));
            // Aucun rapport annexe ni copie du rapport dans les commentaires : la grille officielle est l’unique document.
        }
        async function runAi() {
            if (hasSavedAiEvaluation((submission.reviews || [])[0])) {
                if (triggerButton) {
                    triggerButton.disabled = true;
                    triggerButton.textContent = 'ÉVALUATION IA — EFFECTUÉE';
                    triggerButton.classList.add('is-ai-completed');
                }
                return;
            }
            if (triggerButton) {
                triggerButton.disabled = true;
                triggerButton.textContent = 'ÉVALUATION IA EN COURS…';
            }
            status.textContent = 'Analyse détaillée de la fiche avec le dossier d’exercice, les référentiels EEM/oral et les rapports du jury…';
            aiPanel.hidden = false;
            aiPanel.replaceChildren(node('p', '', 'Analyse critère par critère et vérification des références documentaires…'));
            try {
                var suggestion = await functionsApi('/functions/v1/correct-fiche-ai', {
                    method: 'POST', body: { submission_id: submission.id }
                });
                if (suggestion.readable) {
                    var existingGuideComment = String(comment.value || '').split('ÉVALUATION IA — SYNTHÈSE')[0].trim();
                    var aiFeedbackComment = [
                        'ÉVALUATION IA — SYNTHÈSE',
                        'Points forts : ' + (suggestion.strengths || []).join('\n- '),
                        'Axes de progrès : ' + (suggestion.improvements || []).join('\n- '),
                        'Synthèse : ' + (suggestion.overall_comment || ''),
                        'Évaluation indicative — validation finale réservée à l’Officier Guide.'
                    ].join('\n\n');
                    comment.value = (existingGuideComment ? existingGuideComment + '\n\n' : '') + aiFeedbackComment;
                    rubric.forEach(function (item, index) {
                        var input = criteria.querySelector('[data-rubric-score="' + item.key + '"]');
                        var proposed = (suggestion.criteria || [])[index];
                        if (input && proposed) input.value = String(proposed.grade);
                    });
                    var structured = rubric.map(function (item, index) {
                        return { key: item.key, item: (suggestion.criteria || [])[index] || {} };
                    });
                    updateTotal();
                    structured.forEach(function (entry) {
                        var observation = criteria.querySelector('[data-rubric-observation="' + entry.key + '"]');
                        var proof = criteria.querySelector('[data-rubric-evidence="' + entry.key + '"]');
                        if (observation) observation.value = String(entry.item?.observation || '').trim();
                        if (proof) proof.value = String(entry.item?.evidence || '').trim();
                    });
                    if (!isOral) {
                        formObservation.value = String(suggestion.form_observations || '').trim();
                        formEvidence.value = String(suggestion.form_evidence || '').trim();
                    }
                    // Recalculer après le report des notes ET des annotations Gemini :
                    // updateTotal appelé avant ces champs laissait « à compléter » affiché.
                    updateTotal();
                }
                renderAiSuggestion(suggestion);
                if (suggestion.readable) {
                    var totals = collectScores();
                    var firstCriterion = rubric.find(function (item) { return item.group === 'form'; });
                    if (!totals.complete || (firstCriterion &&
                        (!totals.observations[firstCriterion.key] || !totals.evidence[firstCriterion.key]))) {
                        throw new Error('Évaluation IA non enregistrée : les notes, l’annotation et l’indice documentaire du premier critère sont obligatoires.');
                    }
                    var token = await auth().jeton();
                    var claims = token && decodeClaims(token);
                    if (!claims || !claims.sub) throw new Error('Identité Officier Guide introuvable. Reconnectez-vous.');
                    var aiCommentText = String(comment.value || '').trim();
                    if (!aiCommentText.includes('ÉVALUATION IA — SYNTHÈSE')) {
                        aiCommentText = (aiCommentText ? aiCommentText + '\n\n' : '') +
                            'ÉVALUATION IA — SYNTHÈSE\nÉvaluation indicative — validation finale réservée à l’Officier Guide.';
                    }
                    var allowedChecklist = isOral
                        ? ['oral_operatoire', 'oral_introduction', 'oral_argumentaire', 'oral_conclusion']
                        : ['p_form_pages', 'p_form_header', 'p_form_references', 'p_form_style',
                            'p_intro_context', 'p_intro_solution', 'p_intro_plan',
                            'p_problem_facts', 'p_problem_level', 'p_problem_criteria',
                            'p_solutions_three', 'p_solutions_details', 'p_solutions_risks',
                            'p_opinion', 'p_risk_mitigation', 'p_conclusion'];
                    var savedReviews = await api('fiche_reviews?on_conflict=submission_id%2Cguide_id', {
                        method: 'POST',
                        prefer: 'resolution=merge-duplicates,return=representation',
                        body: {
                            submission_id: submission.id,
                            guide_id: claims.sub,
                            form_grade: totals.formGrade,
                            content_grade: totals.contentGrade,
                            grade: totals.grade,
                            rubric_scores: totals.scores,
                            rubric_observations: totals.observations,
                            rubric_evidence: totals.evidence,
                            form_observations: isOral ? null : totals.observations.form,
                            form_evidence: isOral ? null : totals.evidence.form,
                            jury_checklist: Object.keys(review.jury_checklist || {}).reduce(function (clean, key) {
                                if (allowedChecklist.indexOf(key) !== -1 &&
                                    typeof review.jury_checklist[key] === 'boolean') {
                                    clean[key] = review.jury_checklist[key];
                                }
                                return clean;
                            }, {}),
                            // Une évaluation IA ne peut jamais conserver ni attribuer le statut de validation humaine.
                            status: 'en_attente',
                            comment: aiCommentText
                        }
                    });
                    var savedReview = Array.isArray(savedReviews) ? savedReviews[0] : null;
                    if (!savedReview || String(savedReview.submission_id) !== String(submission.id) ||
                        !String(savedReview.comment || '').includes('ÉVALUATION IA — SYNTHÈSE') ||
                        savedReview.grade === null || savedReview.grade === undefined) {
                        throw new Error('Gemini a répondu, mais Supabase n’a pas confirmé l’enregistrement. Le bouton reste réactivable.');
                    }
                    submission.reviews = [savedReview];
                    submission.rubricFeedbackLoaded = true;
                    var completedCard = triggerButton && triggerButton.closest('details.og-dashboard-ai-details');
                    if (completedCard) completedCard.open = false;
                    if (triggerButton) {
                        triggerButton.textContent = 'ÉVALUATION IA — EFFECTUÉE';
                        triggerButton.disabled = true;
                        triggerButton.classList.add('is-ai-completed');
                        triggerButton.title = 'Évaluation IA enregistrée ; validation finale réservée à l’Officier Guide.';
                    }
                    status.textContent = 'Évaluation IA enregistrée. Vérification et validation finale réservées à l’Officier Guide. Aucun document n’a été téléchargé.';
                } else {
                    status.textContent = 'Le PDF ne peut pas être évalué automatiquement. Vérifiez-le manuellement.';
                }

            } catch (error) {
                status.textContent = error.status === 502 || error.status === 503
                    ? "Service IA temporairement indisponible. Votre fiche n'a pas été corrigée. Vous pouvez réessayer ultérieurement."
                    : 'Correction IA impossible : ' + error.message;
                aiPanel.hidden = true;
            } finally {
                if (triggerButton && !hasSavedAiEvaluation((submission.reviews || [])[0])) {
                    triggerButton.disabled = false;
                    triggerButton.textContent = 'ÉVALUATION IA';
                    triggerButton.classList.remove('is-ai-completed');
                }
            }
        }
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            if (submission.rubricFeedbackLoaded !== true) {
                status.textContent = 'Enregistrement bloqué : les observations structurées BM4 n’ont pas été relues avec succès. Actualisez le tableau avant de réessayer.';
                return;
            }
            var totals = collectScores();
            var firstCriterion = rubric.find(function (item) { return item.group === 'form'; });
            if (firstCriterion && (!totals.observations[firstCriterion.key] || !totals.evidence[firstCriterion.key])) {
                status.textContent = 'Pour le premier critère, renseignez obligatoirement une annotation et un indice documentaire vérifiable (page, passage ou référence).';
                var firstObservationInput = criteria.querySelector('[data-rubric-observation="' + firstCriterion.key + '"]');
                var firstEvidenceInput = criteria.querySelector('[data-rubric-evidence="' + firstCriterion.key + '"]');
                if (firstObservationInput && !firstObservationInput.value.trim()) firstObservationInput.focus();
                else if (firstEvidenceInput) firstEvidenceInput.focus();
                return;
            }
            if (!totals.complete) {
                status.textContent = 'Renseignez une note valide pour chaque critère de la grille.';
                return;
            }
            save.disabled = true;
            status.textContent = 'Enregistrement de l’évaluation…';
            auth().jeton().then(function (token) {
                var claims = token && decodeClaims(token);
                if (!claims || !claims.sub) throw new Error('Identité Officier Guide introuvable. Reconnectez-vous.');
                return api('fiche_reviews?on_conflict=submission_id%2Cguide_id', {
                method: 'POST',
                prefer: 'resolution=merge-duplicates,return=representation',
                body: {
                    submission_id: submission.id,
                    guide_id: claims.sub,
                    form_grade: totals.formGrade,
                    content_grade: totals.contentGrade,
                    grade: totals.grade,
                    rubric_scores: totals.scores,
                    rubric_observations: totals.observations,
                    rubric_evidence: totals.evidence,
                    form_observations: isOral ? null : totals.observations.form,
                    form_evidence: isOral ? null : totals.evidence.form,
                    jury_checklist: (function () {
                        var allowed = isOral
                            ? ['oral_operatoire', 'oral_introduction', 'oral_argumentaire', 'oral_conclusion']
                            : ['p_form_pages', 'p_form_header', 'p_form_references', 'p_form_style',
                                'p_intro_context', 'p_intro_solution', 'p_intro_plan',
                                'p_problem_facts', 'p_problem_level', 'p_problem_criteria',
                                'p_solutions_three', 'p_solutions_details', 'p_solutions_risks',
                                'p_opinion', 'p_risk_mitigation', 'p_conclusion'];
                        var existing = review.jury_checklist && typeof review.jury_checklist === 'object'
                            ? review.jury_checklist : {};
                        return Object.keys(existing).reduce(function (clean, key) {
                            if (allowed.indexOf(key) !== -1 && typeof existing[key] === 'boolean') {
                                clean[key] = existing[key];
                            }
                            return clean;
                        }, {});
                    })(),
                    status: decision.value,
                    comment: comment.value.trim()
                }
            });
            }).then(function (savedReviews) {
                var savedReview = Array.isArray(savedReviews) ? savedReviews[0] : null;
                if (!savedReview || savedReview.submission_id !== submission.id ||
                    savedReview.status !== decision.value) {
                    throw new Error('Supabase n’a pas confirmé le statut de cette évaluation. Aucune confirmation ne peut être affichée.');
                }
                submission.reviews = [savedReview];

                // Afficher immédiatement les exports dans l’interface Officier Guide,
                // sans attendre le rechargement complet de la fiche candidat.
                actions.querySelectorAll('[data-bm4-export-action]').forEach(function (item) { item.remove(); });
                var dossierItems = (candidate.doctrine && Array.isArray(candidate.doctrine.submissions)
                    ? candidate.doctrine.submissions : []).filter(function (item) {
                    return String(item.dossier || '').trim().toLowerCase() ===
                        String(submission.dossier || '').trim().toLowerCase() &&
                        (item.submission_type === 'proposition' || item.submission_type === 'support_oral');
                });
                // Garantir que la fiche qui vient d’être confirmée figure dans le rapport,
                // même si le tableau de bord détenait encore une copie antérieure des soumissions.
                var currentIndex = dossierItems.findIndex(function (item) {
                    return String(item.id) === String(submission.id);
                });
                if (currentIndex >= 0) dossierItems[currentIndex] = submission;
                else dossierItems.push(submission);
                var dossierReport = buildDossierBm4Report(candidate, dossierItems);
                if (savedReview.status === 'valide') {
                    var resultExport = node('button', 'og-dashboard-ai-action', 'Télécharger le résultat');
                    resultExport.type = 'button';
                    resultExport.dataset.bm4ExportAction = 'result';
                    resultExport.addEventListener('click', function () {
                        exportDossierBm4(candidate, dossierItems, resultExport, false);
                    });
                    actions.append(resultExport);
                }
                var hasProposition = dossierReport.evaluations.some(function (item) { return item.type === 'proposition'; });
                var hasOral = dossierReport.evaluations.some(function (item) { return item.type === 'support_oral'; });
                if (hasProposition && hasOral && dossierReport.weightedGrade !== null) {
                    var finalExport = node('button', 'og-dashboard-ai-action is-primary', 'Exporter l’évaluation finale pour le candidat');
                    finalExport.type = 'button';
                    finalExport.dataset.bm4ExportAction = 'final';
                    finalExport.addEventListener('click', function () {
                        exportDossierBm4(candidate, dossierItems, finalExport, true);
                    });
                    actions.append(finalExport);
                }
                status.textContent = savedReview.status === 'valide'
                    ? 'Évaluation enregistrée et confirmée. Le téléchargement du résultat est disponible ci-dessous.'
                    : 'Évaluation enregistrée, mais la fiche reste à valider : les exports officiels apparaîtront après validation.';
                load();
            }).catch(function (error) {
                status.textContent = 'Enregistrement impossible : ' + error.message;
            }).finally(function () { save.disabled = false; });
        });
        if (dialog.showModal) dialog.showModal();
        else dialog.setAttribute('open', '');
        if (runCorrection) runAi();
    }
    function reviewGradeForExport(submission, review) {
        if (!review || review.status !== 'valide') return null;
        var rubric = reviewRubric(submission);
        var scores = review.rubric_scores || {};
        var total = 0;
        var complete = true;
        rubric.forEach(function (criterion) {
            var rawValue = scores[criterion.key];
            var value = rawValue === null || rawValue === undefined || rawValue === '' ? NaN : Number(rawValue);
            if (!Number.isFinite(value) || value < 0 || value > criterion.max) complete = false;
            else total += value;
        });
        return complete ? Math.round(total * 100) / 100 : null;
    }
    function exportFeedbackSection(comment, label, stopLabels) {
        var source = String(comment || '').replace(/\\r\\n|\\n|\\r/g, '\\n');
        var match = new RegExp('(?:^|\\n)' + label + '\\s*:\\s*', 'i').exec(source);
        if (!match) return '';
        var tail = source.slice(match.index + match[0].length);
        var stop = new RegExp('\\n(?:' + stopLabels.join('|') + ')\\s*:', 'i').exec(tail);
        return (stop ? tail.slice(0, stop.index) : tail).trim();
    }
    function buildDossierBm4Report(candidate, dossierItems) {
        var evaluations = [];
        var checklistKeys = {
            proposition: ['p_form_pages', 'p_form_header', 'p_form_references', 'p_form_style',
                'p_intro_context', 'p_intro_solution', 'p_intro_plan',
                'p_problem_facts', 'p_problem_level', 'p_problem_criteria',
                'p_solutions_three', 'p_solutions_details', 'p_solutions_risks',
                'p_opinion', 'p_risk_mitigation', 'p_conclusion'],
            support_oral: ['oral_operatoire', 'oral_introduction', 'oral_argumentaire', 'oral_conclusion']
        };
        dossierItems.forEach(function (submission) {
            var review = (submission.reviews || []).find(function (item) { return item.status === 'valide'; });
            var grade = reviewGradeForExport(submission, review);
            if (grade === null) return;
            var type = submission.submission_type;
            var rubric = reviewRubric(submission);
            evaluations.push({
                type: type,
                label: type === 'support_oral' ? 'Fichette orale' : 'Fiche de proposition',
                grade: grade,
                rubricScores: review.rubric_scores || {},
                rubricObservations: review.rubric_observations || {},
                rubricEvidence: review.rubric_evidence || {},
                criteria: rubric.map(function (criterion) {
                    return { key: criterion.key, label: criterion.label, max_grade: criterion.max };
                }),
                juryChecklist: (checklistKeys[type] || []).map(function (key) {
                    return { key: key, label: key, checked: Boolean(review.jury_checklist && review.jury_checklist[key]) };
                }),
                comment: review.comment || '',
                formObservations: review.form_observations || review.rubric_observations?.form || review.rubric_observations?.operatoire_forme || '',
                formEvidence: review.form_evidence || review.rubric_evidence?.form || review.rubric_evidence?.operatoire_forme || '',
                reviewedAt: review.reviewed_at || new Date().toISOString()
            });
        });
        var proposition = evaluations.find(function (item) { return item.type === 'proposition'; });
        var oral = evaluations.find(function (item) { return item.type === 'support_oral'; });
        var weightedGrade = proposition && oral
            ? Math.round((proposition.grade * 0.7 + oral.grade * 0.3) * 100) / 100
            : null;
        var propositionStrengths = proposition && exportFeedbackSection(proposition.comment, 'Points forts', ['Axes de progrès', 'Axes d’amélioration', 'Synthèse']);
        var oralStrengths = oral && exportFeedbackSection(oral.comment, 'Points forts', ['Axes de progrès', 'Axes d’amélioration', 'Synthèse']);
        var strengths = [
            propositionStrengths && 'FICHE DR — FICHE DE PROPOSITION\\n' + propositionStrengths,
            oralStrengths && 'FICHE DR — FICHE SUPPORT ORAL\\n' + oralStrengths
        ].filter(Boolean);
        var propositionImprovements = proposition && (
            exportFeedbackSection(proposition.comment, 'Axes de progrès', ['Synthèse', 'Comparaison avec la fiche écrite']) ||
            exportFeedbackSection(proposition.comment, 'Axes d’amélioration', ['Synthèse', 'Comparaison avec la fiche écrite'])
        );
        var oralImprovements = oral && (
            exportFeedbackSection(oral.comment, 'Axes de progrès', ['Synthèse', 'Comparaison avec la fiche écrite']) ||
            exportFeedbackSection(oral.comment, 'Axes d’amélioration', ['Synthèse', 'Comparaison avec la fiche écrite'])
        );
        var improvements = [
            propositionImprovements && 'FICHE DR — FICHE DE PROPOSITION\\n' + propositionImprovements,
            oralImprovements && 'FICHE DR — FICHE SUPPORT ORAL\\n' + oralImprovements
        ].filter(Boolean);
        var identity = candidate.candidate || {};
        var subjectItem = dossierItems.find(function (item) { return item.subject || item.title; }) || {};
        return {
            candidateName: candidateName(candidate),
            specialty: identity.specialty || '',
            dossier: String(dossierItems[0] && dossierItems[0].dossier || ''),
            subject: subjectItem.subject || subjectItem.title || 'Évaluation BM4',
            guideName: 'Officier Guide',
            evaluations: evaluations,
            weightedGrade: weightedGrade,
            strengths: strengths,
            improvements: improvements,
            exportedAt: new Date().toLocaleDateString('fr-FR')
        };
    }
    async function exportDossierBm4(candidate, dossierItems, button, finalOnly) {
        var originalLabel = button.textContent;
        button.disabled = true;
        button.textContent = 'Génération du PDF…';
        try {
            var report = buildDossierBm4Report(candidate, dossierItems);
            var hasProposition = report.evaluations.some(function (item) { return item.type === 'proposition'; });
            var hasOral = report.evaluations.some(function (item) { return item.type === 'support_oral'; });
            if (!report.evaluations.length) throw new Error('Aucune évaluation validée à exporter.');
            if (finalOnly && (!hasProposition || !hasOral || report.weightedGrade === null)) {
                throw new Error('L’évaluation finale nécessite la validation des deux fiches par l’Officier Guide.');
            }
            var pdfModule = await import('./bm4-official-pdf.mjs');
            var pdf = await pdfModule.createOfficialBm4Pdf(report);
            var url = URL.createObjectURL(pdf);
            var link = node('a');
            var filename = report.candidateName.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
                .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidat';
            link.href = url;
            link.download = finalOnly
                ? 'Evaluation_finale_BM4_' + filename + '_Dossier_' + report.dossier + '.pdf'
                : 'Compte_rendu_BM4_Dossier_' + filename + '_' + report.dossier +
                    (report.weightedGrade === null ? '_Partielle' : '_Complet_70_30') + '.pdf';
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
            setStatus((finalOnly ? 'Évaluation finale BM4 exportée pour ' : 'Grille BM4 officielle téléchargée pour ') +
                report.candidateName + '.', false);
        } catch (error) {
            setStatus('Export PDF impossible : ' + (error.message || error), true);
        } finally {
            button.disabled = false;
            button.textContent = originalLabel;
        }
    }
    function renderOdsEvaluationOverview(candidateId, historySection, historyTarget) {
        var section = node('details', 'og-candidate-profile-accordion og-candidate-profile-ai og-dashboard-ai-correction og-dashboard-ods-guidance');
        var summary = node('summary');
        summary.append(node('span', 'og-dashboard-ai-summary-label', 'Accompagnement et diagnostics qualitatifs ODS'));
        section.append(summary);

        var content = node('div', 'og-candidate-profile-accordion-content');
        var card = node('article', 'og-dashboard-ai-grid-card');
        var copy = node('div', 'og-dashboard-ai-grid-content');
        copy.append(node('p', 'og-dashboard-ai-grid-kicker', 'PARCOURS DE PRÉPARATION · ODS'));
        copy.append(node('h4', '', 'Référentiel de diagnostic qualitatif ODS'));
        copy.append(node('p', '', 'L’accompagnement ODS porte sur trois travaux indépendants. Chaque dépôt possède son propre historique de versions et son diagnostic qualitatif.'));
        var status = node('p', 'og-dashboard-cv-ai-status');
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        [
            ['cv', 'CV ODS', 'Analyse du parcours, des compétences, des responsabilités, des résultats et de l’adéquation avec la spécialité visée.'],
            ['synthese', 'Note de synthèse', 'Analyse de la compréhension du dossier, de la hiérarchisation des informations, de la problématique, du plan et de la qualité de la synthèse.'],
            ['question_associee', 'Question associée', 'Analyse de la compréhension du sujet, de la construction de la réflexion, des idées directrices et secondaires, des exemples et de l’argumentation.']
        ].forEach(function (entry) {
            var item = node('div', 'og-dashboard-ods-guidance-item');
            item.append(node('strong', '', entry[1]), node('p', '', entry[2]));
            var launch = node('button', 'og-dashboard-ai-action is-primary', 'Lancer le diagnostic IA — ' + entry[1]);
            launch.type = 'button';
            launch.addEventListener('click', async function () {
                launch.disabled = true;
                launch.textContent = 'Recherche du dernier dépôt…';
                status.textContent = '';
                try {
                    var rows = await api('doctrine_submissions?select=id,evaluation_status,version_number' +
                        '&user_id=eq.' + encodeURIComponent(candidateId) +
                        '&concours=eq.ODS&type_document=eq.' + encodeURIComponent(entry[0]) +
                        '&order=created_at.desc&limit=1');
                    var record = Array.isArray(rows) ? rows[0] : null;
                    if (!record) throw new Error('Aucun dépôt de ce type n’est disponible pour ce candidat.');
                    if (record.evaluation_status === 'valide_og') {
                        throw new Error('La dernière version est déjà validée par l’Officier Guide. Déposez une nouvelle version pour relancer un diagnostic.');
                    }
                    launch.textContent = 'Diagnostic IA en cours…';
                    var result = await functionsApi('/functions/v1/diagnose-ods-submission', {
                        body: { submission_id: record.id }
                    });
                    if (!result || !result.success || !result.diagnostic) {
                        throw new Error('Le moteur n’a pas confirmé l’enregistrement du diagnostic.');
                    }
                    status.textContent = 'Diagnostic qualitatif enregistré pour ' + entry[1] + ' — version V' + record.version_number + '.';
                    if (historySection) historySection.open = true;
                    if (historyTarget) await renderOdsWorkHistory(historyTarget, candidateId);
                    launch.textContent = 'Diagnostic IA effectué — ' + entry[1];
                } catch (error) {
                    status.textContent = error.message || String(error);
                    status.classList.add('is-error');
                    launch.textContent = 'Réessayer — ' + entry[1];
                    launch.disabled = false;
                }
            });
            item.append(launch);
            copy.append(item);
        });
        copy.append(status);
        copy.append(node('p', '', 'Le diagnostic IA est exclusivement qualitatif : aucune note, aucun classement et aucune décision automatique. L’Officier Guide examine les observations, formule son appréciation et conserve la validation finale de chaque version.'));
        copy.append(node('p', 'og-dashboard-muted', 'Les dépôts, diagnostics, observations de l’Officier Guide et validations sont consultables dans « Travaux ODS et historique des versions ».'));
        card.append(copy);
        content.append(card);
        section.append(content);
        return section;
    }

    function renderAiCorrection(candidate) {
        var section = node('details', 'og-candidate-profile-accordion og-candidate-profile-ai og-dashboard-ai-correction');
        var summary = node('summary');
        summary.append(node('span', 'og-dashboard-ai-summary-label', 'Correction assistée par IA'));
        var pendingCount = pendingAiCorrectionCount(candidate);
        var pendingBadge = node('span', 'og-dashboard-ai-pending-badge', String(pendingCount));
        pendingBadge.hidden = pendingCount === 0;
        pendingBadge.setAttribute('role', 'status');
        pendingBadge.setAttribute('aria-live', 'polite');
        pendingBadge.setAttribute('aria-label', pendingCount + ' fiche(s) à corriger');
        summary.append(pendingBadge);
        section.append(summary);
        var content = node('div', 'og-candidate-profile-accordion-content');
        var gridCard = node('article', 'og-dashboard-ai-grid-card');
        var gridContent = node('div', 'og-dashboard-ai-grid-content');
        gridContent.append(node('p', 'og-dashboard-ai-grid-kicker', 'RÉFÉRENTIEL OFFICIEL · BM4'));
        gridContent.append(node('h4', '', 'Grille interactive d’évaluation BM4'));
        gridContent.append(node('p', '', 'Évaluez la fiche de proposition (70 %) et la fiche support oral (30 %). La moyenne pondérée est calculée sur 20 lorsque les deux fiches sont validées par l’Officier Guide.'));
        gridContent.append(node('p', '', 'Le bouton ÉVALUATION IA analyse la fiche selon son barème officiel, avec les points forts et les axes d’amélioration propres à chaque fiche. Aucune fiche de rapport annexe n’est produite. Après l’enregistrement de cette proposition, utilisez VÉRIFIER ET VALIDER pour rouvrir la grille, contrôler les notes et annotations, puis enregistrer votre décision. La note IA reste indicative : la validation finale appartient exclusivement à l’Officier Guide.'));
        var gridActions = node('div', 'og-dashboard-ai-grid-actions');
        var gridOpen = node('a', 'og-dashboard-ai-grid-link is-primary', 'Consulter la grille PDF officielle');
        gridOpen.href = 'https://domino2801-cmyk.github.io/DOCTRINE/app/grille-evaluation-synthese-bm4-interactive.pdf';
        gridOpen.target = '_blank';
        gridOpen.rel = 'noopener noreferrer';
        var gridDownload = node('a', 'og-dashboard-ai-grid-link', 'Télécharger la grille officielle vierge');
        gridDownload.href = 'https://domino2801-cmyk.github.io/DOCTRINE/app/grille-evaluation-synthese-bm4-interactive.pdf';
        gridDownload.setAttribute('download', 'grille-evaluation-synthese-bm4-interactive.pdf');
        gridDownload.rel = 'noopener noreferrer';
        gridActions.append(gridOpen, gridDownload);
        gridCard.append(gridContent, gridActions);
        content.append(gridCard);
        var items = (candidate.doctrine && Array.isArray(candidate.doctrine.submissions)
            ? candidate.doctrine.submissions : []).filter(function (submission) {
            return submission.submission_type === 'proposition' || submission.submission_type === 'support_oral';
        });
        if (!items.length) {
            content.append(node('p', 'og-dashboard-muted', 'Aucune fiche de proposition ou fiche support oral transmise.'));
            section.append(content);
            return section;
        }
        var groups = Object.create(null);
        items.forEach(function (submission) {
            var key = String(submission.dossier || 'Non renseigné');
            (groups[key] || (groups[key] = [])).push(submission);
        });
        Object.keys(groups).sort(function (a, b) {
            return a.localeCompare(b, 'fr', { numeric: true });
        }).forEach(function (dossier) {
            var group = node('section', 'og-dashboard-ai-dossier');
            group.append(node('h4', '', 'DOSSIER ' + dossier));
            var dossierItems = groups[dossier].slice();
            var dossierReport = buildDossierBm4Report(candidate, dossierItems);
            var hasProposition = dossierReport.evaluations.some(function (item) { return item.type === 'proposition'; });
            var hasOral = dossierReport.evaluations.some(function (item) { return item.type === 'support_oral'; });
            if (dossierReport.evaluations.length) {
                var dossierExports = node('div', 'og-dashboard-ai-actions og-dashboard-dossier-exports');
                var officialGridButton = node('button', 'og-dashboard-ai-action', 'Télécharger le compte rendu BM4');
                officialGridButton.type = 'button';
                officialGridButton.addEventListener('click', function () {
                    exportDossierBm4(candidate, dossierItems, officialGridButton, false);
                });
                dossierExports.append(officialGridButton);
                if (hasProposition && hasOral && dossierReport.weightedGrade !== null) {
                    var finalExportButton = node('button', 'og-dashboard-ai-action is-primary', 'Exporter l’évaluation finale pour le candidat');
                    finalExportButton.type = 'button';
                    finalExportButton.addEventListener('click', function () {
                        exportDossierBm4(candidate, dossierItems, finalExportButton, true);
                    });
                    dossierExports.append(finalExportButton);
                }
                group.append(dossierExports);
            }
            dossierItems.sort(function (a, b) {
                return (a.submission_type === 'proposition' ? 0 : 1) -
                    (b.submission_type === 'proposition' ? 0 : 1);
            }).forEach(function (submission) {
                var isOral = submission.submission_type === 'support_oral';
                var review = (submission.reviews || [])[0] || null;
                var card = node('article', 'og-dashboard-ai-card');
                var title = isOral ? 'FICHE SUPPORT ORAL' : 'FICHE DE PROPOSITION';
                var aiAlreadySaved = hasSavedAiEvaluation(review);
                var state = review && review.status === 'valide'
                    ? 'Validée par l’Officier Guide'
                    : aiAlreadySaved ? 'À vérifier par l’Officier Guide'
                    : !review || !review.status || review.status === 'en_attente'
                        ? 'En attente d’évaluation'
                        : review.status === 'a_reprendre' ? 'À reprendre' : 'Évaluation enregistrée';
                var grade = review && review.grade !== null && review.grade !== undefined
                    ? ' · ' + Number(review.grade).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' / 20' : '';
                var details = node('details', 'og-dashboard-ai-details');
                details.open = !aiAlreadySaved;
                var summary = node('summary', 'og-dashboard-ai-summary');
                summary.append(node('strong', '', title), node('span', 'og-dashboard-ai-state', state + grade));
                details.append(summary);
                if (review && review.comment) {
                    var commentHeading = node('strong', 'og-dashboard-ai-comment-heading',
                        'Commentaires de l’Officier Guide');
                    details.append(commentHeading);
                    var commentText = String(review.comment);
                    var strengths = exportFeedbackSection(commentText, 'Points forts',
                        ['Axes de progrès', 'Axes d’amélioration', 'Synthèse']);
                    var improvements = exportFeedbackSection(commentText, 'Axes de progrès',
                        ['Synthèse', 'Comparaison avec la fiche écrite']) ||
                        exportFeedbackSection(commentText, 'Axes d’amélioration',
                            ['Synthèse', 'Comparaison avec la fiche écrite']);
                    var synthesis = exportFeedbackSection(commentText, 'Synthèse',
                        ['Comparaison avec la fiche écrite']);
                    if (strengths || improvements || synthesis) {
                        var feedback = node('div', 'og-dashboard-ai-feedback');
                        feedback.append(node('p', 'og-dashboard-ai-feedback-kicker', 'ÉVALUATION IA — SYNTHÈSE'));
                        [
                            ['Points forts', strengths],
                            ['Axes de progrès', improvements],
                            ['Synthèse', synthesis]
                        ].forEach(function (entry) {
                            if (!entry[1]) return;
                            var block = node('section', 'og-dashboard-ai-feedback-section');
                            block.append(node('strong', '', entry[0]));
                            var paragraph = node('p', 'og-dashboard-ai-result');
                            paragraph.textContent = entry[1];
                            block.append(paragraph);
                            feedback.append(block);
                        });
                        details.append(feedback);
                    } else {
                        // Conserver intégralement les commentaires libres et les anciennes évaluations.
                        var result = node('p', 'og-dashboard-ai-result');
                        result.textContent = commentText;
                        details.append(result);
                    }
                }
                var actions = node('div', 'og-dashboard-ai-actions');
                var openButton = node('button', 'og-dashboard-ai-action is-primary',
                    isOral ? 'Ouvrir la fiche support oral' : 'Ouvrir la fiche de proposition');
                openButton.type = 'button';
                var correctionButton = node('button', 'og-dashboard-ai-action' + (aiAlreadySaved ? ' is-ai-completed' : ''),
                    aiAlreadySaved ? 'ÉVALUATION IA — EFFECTUÉE' : 'ÉVALUATION IA');
                correctionButton.type = 'button';
                [openButton, correctionButton].forEach(function (button) {
                    button.disabled = !submission.storage_path;
                    button.title = submission.storage_path ? button.textContent : 'Aucun PDF archivé pour cette fiche.';
                });
                correctionButton.disabled = !submission.storage_path || aiAlreadySaved;
                if (aiAlreadySaved) correctionButton.title = 'Évaluation IA enregistrée ; validation finale réservée à l’Officier Guide.';
                openButton.addEventListener('click', function () {
                    openCandidatePdf(candidate, submission, openButton);
                });
                correctionButton.addEventListener('click', function () {
                    openDashboardReview(candidate, submission, true, correctionButton);
                });
                actions.append(openButton, correctionButton);
                if (aiAlreadySaved) {
                    var validationButton = node('button', 'og-dashboard-ai-action is-primary',
                        review.status === 'valide' ? 'CONSULTER / MODIFIER LA VALIDATION' : 'VÉRIFIER ET VALIDER');
                    validationButton.type = 'button';
                    validationButton.title = 'Rouvrir la grille de notation pour vérifier les critères et enregistrer la décision de l’Officier Guide.';
                    validationButton.addEventListener('click', function () {
                        openDashboardReview(candidate, submission, false, validationButton);
                    });
                    actions.append(validationButton);
                }
                details.append(actions);
                card.append(details);
                group.append(card);
            });
            content.append(group);
        });
        section.append(content);
        return section;
    }
    var exerciseLibraryForm = null;
    var exerciseLibrarySelectedId = '';
    function exerciseLibraryAdminForm(type, item) {
        if (dashboardMode !== 'admin') return;
        if (!exerciseLibraryForm) {
            exerciseLibraryForm = node('form', 'og-dashboard-library-admin-form');
            exerciseLibraryForm.addEventListener('submit', saveExerciseLibraryItem);
        }
        exerciseLibraryForm.replaceChildren();
        var heading = node('h4', '', (item ? 'Modifier ' : 'Ajouter ') + (type === 'exercise' ? 'un dossier d’exercice' : 'une correction'));
        exerciseLibraryForm.append(heading);
        function field(labelText, name, value, tag, required) {
            var label = node('label', 'og-dashboard-library-admin-field', labelText);
            var input = node(tag || 'input');
            input.name = name;
            input.value = value || '';
            input.required = !!required;
            if (tag === 'textarea') input.rows = 3;
            label.append(input);
            exerciseLibraryForm.append(label);
            return input;
        }
        exerciseLibraryForm.dataset.type = type;
        exerciseLibraryForm.dataset.id = item ? item.id : '';
        field('Titre', 'title', item && item.title, 'input', true);
        if (type === 'exercise') field('Catégorie', 'category', item && item.category || 'Général', 'input', false);
        else {
            var label = node('label', 'og-dashboard-library-admin-field', 'Dossier associé');
            var select = node('select');
            select.name = 'exercise_id';
            exerciseLibraryItems.forEach(function (exercise) {
                var option = node('option', '', exercise.title);
                option.value = exercise.id;
                select.append(option);
            });
            select.value = item ? item.exercise_id : exerciseLibrarySelectedId || '';
            label.append(select);
            exerciseLibraryForm.append(label);
        }
        field('Description', 'description', item && item.description, 'textarea', false);
        field('Lien Google Drive', 'drive_url', item && item.drive_url, 'input', true);
        var levelLabel = node('label', 'og-dashboard-library-admin-field', 'Difficulté');
        var level = node('select');
        level.name = 'difficulty_level';
        EXERCISE_LEVELS.forEach(function (entry, index) {
            var option = node('option', '', entry.label);
            option.value = String(index + 1);
            level.append(option);
        });
        level.value = String(item && item.difficulty_level || 1);
        levelLabel.append(level);
        exerciseLibraryForm.append(levelLabel);
        var publishLabel = node('label', 'og-dashboard-library-admin-publish');
        var publish = node('input');
        publish.type = 'checkbox';
        publish.name = 'is_published';
        publish.checked = item ? !!item.is_published : true;
        publishLabel.append(publish, node('span', '', 'Publier pour les Officiers Guides'));
        exerciseLibraryForm.append(publishLabel);
        var buttons = node('div', 'og-dashboard-library-admin-actions');
        var save = node('button', 'og-dashboard-download', 'Enregistrer');
        save.type = 'submit';
        var cancel = node('button', 'og-dashboard-download', 'Annuler');
        cancel.type = 'button';
        cancel.addEventListener('click', function () { exerciseLibraryForm.hidden = true; });
        buttons.append(save, cancel);
        exerciseLibraryForm.append(buttons);
        exerciseLibraryForm.hidden = false;
        exerciseLibraryNode.prepend(exerciseLibraryForm);
        exerciseLibraryForm.querySelector('[name="title"]').focus();
    }
    function saveExerciseLibraryItem(event) {
        event.preventDefault();
        if (dashboardMode !== 'admin' || !exerciseLibraryForm) return;
        var form = exerciseLibraryForm;
        var type = form.dataset.type;
        var id = form.dataset.id;
        var payload = {
            title: form.querySelector('[name="title"]').value.trim(),
            description: form.querySelector('[name="description"]').value.trim(),
            drive_url: form.querySelector('[name="drive_url"]').value.trim(),
            difficulty_level: Number(form.querySelector('[name="difficulty_level"]').value),
            is_published: form.querySelector('[name="is_published"]').checked,
            updated_at: new Date().toISOString()
        };
        if (type === 'exercise') payload.category = form.querySelector('[name="category"]').value.trim() || 'Général';
        else payload.exercise_id = form.querySelector('[name="exercise_id"]').value;
        if (!payload.title || !safeDriveUrl(payload.drive_url) || (type === 'correction' && !payload.exercise_id)) {
            setStatus('Vérifiez le titre, le lien Google Drive et le dossier associé.', true);
            return;
        }
        var table = type === 'exercise' ? 'guide_exercise_library' : 'guide_correction_library';
        var path = table + (id ? '?id=eq.' + encodeURIComponent(id) : '');
        api(path, { method: id ? 'PATCH' : 'POST', prefer: 'return=representation', body: payload })
            .then(function () { form.hidden = true; return loadExerciseLibraries(); })
            .catch(function (error) { setStatus('Enregistrement impossible : ' + (error.message || 'erreur inconnue'), true); });
    }
    function setExerciseLibraryPublished(type, item, published) {
        if (dashboardMode !== 'admin') return;
        var table = type === 'exercise' ? 'guide_exercise_library' : 'guide_correction_library';
        api(table + '?id=eq.' + encodeURIComponent(item.id), {
            method: 'PATCH',
            prefer: 'return=representation',
            body: { is_published: !!published, updated_at: new Date().toISOString() }
        }).then(loadExerciseLibraries).catch(function (error) {
            setStatus('Modification de la publication impossible : ' + (error.message || 'erreur inconnue'), true);
        });
    }
    function deleteExerciseLibraryItem(type, item) {
        if (dashboardMode !== 'admin') return;
        var label = type === 'exercise' ? 'ce dossier et ses corrections associées' : 'cette correction';
        if (!window.confirm('Supprimer définitivement « ' + item.title + ' » (' + label + ') ?')) return;
        var table = type === 'exercise' ? 'guide_exercise_library' : 'guide_correction_library';
        api(table + '?id=eq.' + encodeURIComponent(item.id), { method: 'DELETE' })
            .then(loadExerciseLibraries)
            .catch(function (error) {
                setStatus('Suppression impossible. Pour un dossier, supprimez d’abord ses corrections. ' + (error.message || ''), true);
            });
    }
    function renderExerciseLibraries() {
        if (!exerciseLibraryNode) return;
        exerciseLibraryNode.replaceChildren();
        if (dashboardMode === 'admin') {
            var adminToolbar = node('div', 'og-dashboard-library-admin-toolbar');
            var addExerciseButton = node('button', 'og-dashboard-download', '+ Ajouter un dossier d’exercice');
            addExerciseButton.type = 'button';
            addExerciseButton.addEventListener('click', function () { exerciseLibraryAdminForm('exercise', null); });
            var addCorrectionButton = node('button', 'og-dashboard-download', '+ Ajouter une correction');
            addCorrectionButton.type = 'button';
            addCorrectionButton.disabled = !exerciseLibraryItems.length;
            addCorrectionButton.addEventListener('click', function () {
                exerciseLibrarySelectedId = exerciseLibraryItems[0] ? exerciseLibraryItems[0].id : '';
                exerciseLibraryAdminForm('correction', null);
            });
            adminToolbar.append(addExerciseButton, addCorrectionButton);
            exerciseLibraryNode.append(adminToolbar);
            exerciseLibraryForm = null;
        }
        var list = node('div', 'og-dashboard-library-levels');
        EXERCISE_LEVELS.concat([{ value: 'ODS', label: 'PARCOURS ODS — Exercices thématiques', name: 'ODS' }]).forEach(function (level) {
            var levelRows = exerciseLibraryItems.filter(function (exercise) {
                var isOds = String(exercise.category || '').trim().toUpperCase() === 'ODS';
                if (level.value === 'ODS') return isOds;
                return !isOds && String(Math.max(1, Math.min(4, Number(exercise.difficulty_level) || 1))) === level.value;
            });
            var group = node('details', 'og-dashboard-library-level-group');
            var summary = node('summary', 'og-dashboard-library-level-heading');
            var levelTitle = node('span', 'og-dashboard-library-level-title', level.label);
            var levelCount = node('span', 'og-dashboard-library-level-count',
                levelRows.length + (levelRows.length > 1 ? ' exercices' : ' exercice'));
            // Le summary est l’unique commande native du details : aucun bouton
            // ni autre contrôle interactif ne doit être imbriqué dans cet élément.
            summary.append(levelTitle, levelCount);
            group.append(summary);
            if (!levelRows.length) {
                group.append(node('p', 'og-dashboard-empty og-dashboard-library-level-empty',
                    'Aucun exercice publié à ce niveau.'));
            } else {
                var cards = node('div', 'og-dashboard-library-grid');
                levelRows.forEach(function (exercise) {
                    var card = node('article', 'og-dashboard-library-card');
                    var difficulty = Number(exercise.difficulty_level) || 1;
                    var starsBadge = node('span', 'og-dashboard-library-stars');
                    if (level.value === 'ODS') {
                        starsBadge.append(node('span', 'og-dashboard-library-stars-label og-dashboard-library-ods-badge', 'ODS'));
                    } else {
                        starsBadge.append(
                            node('span', 'og-dashboard-library-stars-icons', '★'.repeat(difficulty)),
                            node('span', 'og-dashboard-library-stars-label', EXERCISE_LEVELS[difficulty - 1].name)
                        );
                    }
                    var cardHeader = node('div', 'og-dashboard-library-card-header');
                    var identity = node('div', 'og-dashboard-library-card-identity');
                    var title = node('h4', '', exercise.title);
                    identity.append(starsBadge, title);
                    cardHeader.append(identity);
                    var metadata = node('div', 'og-dashboard-library-card-meta');
                    if (exercise.category) metadata.append(node('span', 'og-dashboard-library-category', exercise.category));
                    if (dashboardMode === 'admin') {
                        metadata.append(node('span', 'og-dashboard-library-status' + (exercise.is_published ? ' is-published' : ' is-disabled'),
                            exercise.is_published ? 'Publié' : 'Désactivé'));
                    }
                    if (metadata.childNodes.length) cardHeader.append(metadata);
                    card.append(cardHeader);
                    if (dashboardMode === 'admin' && !exercise.is_published) {
                        card.append(node('span', 'og-dashboard-library-status is-disabled og-dashboard-library-status-note', 'Non visible par les Officiers Guides'));
                    }
                    if (exercise.description) card.append(node('p', '', exercise.description));
                    var actions = node('div', 'og-dashboard-library-actions');
                    var open = node('button', 'og-dashboard-download', 'Télécharger');
                    open.classList.add('og-dashboard-library-action-primary');
                    open.type = 'button';
                    open.addEventListener('click', function () {
                        openDriveInViewer(exercise.drive_url, exercise.title);
                    });
                    actions.append(open);
                    if (dashboardMode === 'admin') {
                        var editExercise = node('button', 'og-dashboard-download', 'Modifier');
                        editExercise.type = 'button';
                        editExercise.addEventListener('click', function () { exerciseLibraryAdminForm('exercise', exercise); });
                        var publishExercise = node('button', 'og-dashboard-download', exercise.is_published ? 'Désactiver' : 'Réactiver');
                        publishExercise.type = 'button';
                        publishExercise.addEventListener('click', function () {
                            setExerciseLibraryPublished('exercise', exercise, !exercise.is_published);
                        });
                        var deleteExercise = node('button', 'og-dashboard-download', 'Supprimer');
                        deleteExercise.classList.add('og-dashboard-library-action-danger');
                        deleteExercise.type = 'button';
                        deleteExercise.addEventListener('click', function () { deleteExerciseLibraryItem('exercise', exercise); });
                        var addRelatedCorrection = node('button', 'og-dashboard-download', '+ Ajouter une correction');
                        addRelatedCorrection.classList.add('og-dashboard-library-action-secondary');
                        addRelatedCorrection.type = 'button';
                        addRelatedCorrection.addEventListener('click', function () {
                            exerciseLibrarySelectedId = exercise.id;
                            exerciseLibraryAdminForm('correction', null);
                        });
                        var exerciseMenu = node('details', 'og-dashboard-library-menu');
                        var exerciseMenuSummary = node('summary', '', '⋯');
                        exerciseMenuSummary.setAttribute('aria-label', 'Autres actions pour ' + exercise.title);
                        var exerciseMenuItems = node('div', 'og-dashboard-library-menu-items');
                        exerciseMenuItems.append(editExercise, publishExercise, deleteExercise);
                        exerciseMenu.append(exerciseMenuSummary, exerciseMenuItems);
                        actions.append(addRelatedCorrection, exerciseMenu);
                    }
                    var related = correctionLibraryItems.filter(function (correction) {
                        return correction.exercise_id === exercise.id;
                    });
                    if (related.length) {
                        var details = node('details', 'og-dashboard-library-corrections');
                        var correctionSummary = node('summary', '', 'Corrections disponibles (' + related.length + ')');
                        details.append(correctionSummary);
                        related.forEach(function (correction) {
                            var line = node('div', 'og-dashboard-library-correction');
                            var correctionLevel = Math.max(1, Math.min(4, Number(correction.difficulty_level) || difficulty));
                            line.append(node('span', 'og-dashboard-library-correction-stars',
                                level.value === 'ODS' ? 'ODS · Correction associée' :
                                    '★'.repeat(correctionLevel) + ' · ' + EXERCISE_LEVELS[correctionLevel - 1].name));
                            var correctionTitle = node('strong', '', correction.title);
                            if (dashboardMode === 'admin' && !correction.is_published) {
                                correctionTitle.append(node('span', 'og-dashboard-library-status is-disabled', ' · Désactivée'));
                            }
                            var correctionActions = node('div', 'og-dashboard-library-actions');
                            var link = node('button', 'og-dashboard-download', 'Télécharger');
                            link.classList.add('og-dashboard-library-action-primary');
                            link.type = 'button';
                            link.addEventListener('click', function () {
                                openDriveInViewer(correction.drive_url, correction.title);
                            });
                            correctionActions.append(link);
                            if (dashboardMode === 'admin') {
                                var editCorrection = node('button', 'og-dashboard-download', 'Modifier');
                                editCorrection.type = 'button';
                                editCorrection.addEventListener('click', function () { exerciseLibraryAdminForm('correction', correction); });
                                var publishCorrection = node('button', 'og-dashboard-download', correction.is_published ? 'Désactiver' : 'Réactiver');
                                publishCorrection.type = 'button';
                                publishCorrection.addEventListener('click', function () {
                                    setExerciseLibraryPublished('correction', correction, !correction.is_published);
                                });
                                var deleteCorrection = node('button', 'og-dashboard-download', 'Supprimer');
                                deleteCorrection.classList.add('og-dashboard-library-action-danger');
                                deleteCorrection.type = 'button';
                                deleteCorrection.addEventListener('click', function () { deleteExerciseLibraryItem('correction', correction); });
                                var correctionMenu = node('details', 'og-dashboard-library-menu');
                                var correctionMenuSummary = node('summary', '', '⋯');
                                correctionMenuSummary.setAttribute('aria-label', 'Autres actions pour la correction ' + correction.title);
                                var correctionMenuItems = node('div', 'og-dashboard-library-menu-items');
                                correctionMenuItems.append(editCorrection, publishCorrection, deleteCorrection);
                                correctionMenu.append(correctionMenuSummary, correctionMenuItems);
                                correctionActions.append(correctionMenu);
                            }
                            line.append(correctionTitle, correctionActions);
                            if (correction.description) line.append(node('p', '', correction.description));
                            details.append(line);
                        });
                        card.append(details);
                    }
                    card.append(actions);
                    cards.append(card);
                });
                group.append(cards);
            }
            list.append(group);
        });
        exerciseLibraryNode.append(list);
    }
    function loadExerciseLibraries() {
        if (!exerciseLibraryNode) return Promise.resolve();
        return Promise.allSettled([
            api('guide_exercise_library?select=id,title,category,description,drive_url,difficulty_level,sort_order,is_published&' + (dashboardMode === 'admin' ? '' : 'is_published=eq.true&') + 'order=difficulty_level.asc,sort_order.asc,title.asc'),
            api('guide_correction_library?select=id,exercise_id,title,description,drive_url,difficulty_level,sort_order,is_published&' + (dashboardMode === 'admin' ? '' : 'is_published=eq.true&') + 'order=difficulty_level.asc,sort_order.asc,title.asc')
        ]).then(function (results) {
            exerciseLibraryItems = results[0].status === 'fulfilled' && Array.isArray(results[0].value) ? results[0].value : [];
            correctionLibraryItems = results[1].status === 'fulfilled' && Array.isArray(results[1].value) ? results[1].value : [];
            renderExerciseLibraries();
            if (results.some(function (result) { return result.status === 'rejected'; })) {
                exerciseLibraryNode.append(node('p', 'og-dashboard-muted', 'La bibliothèque des exercices et corrections est momentanément indisponible.'));
            }
        });
    }
    var courseAdminForm = null;
    var courseProposalList = null;
    var courseProposalArea = null;
    function openCourseAdminForm(course) {
        if (dashboardMode !== 'admin') return;
        if (!courseAdminForm) {
            courseAdminForm = node('form', 'og-dashboard-course-admin-form');
            courseAdminForm.addEventListener('submit', saveCourseAdminForm);
        }
        courseAdminForm.replaceChildren();
        courseAdminForm.dataset.id = course ? course.id : '';
        courseAdminForm.append(node('h4', '', course ? 'Modifier le cours' : 'Ajouter un cours'));
        function field(labelText, name, value, tag, required, maxLength) {
            var label = node('label', 'og-dashboard-course-admin-field', labelText);
            var input = node(tag || 'input');
            input.name = name; input.value = value || ''; input.required = !!required;
            if (maxLength) input.maxLength = maxLength;
            if (tag === 'textarea') input.rows = 3;
            label.append(input); courseAdminForm.append(label);
        }
        field('Intitulé du cours', 'title', course && course.title, 'input', true, 160);
        field('Catégorie', 'category', course && course.category, 'input', true, 100);
        field('Description', 'description', course && course.description, 'textarea', false, 1200);
        field('Lien Google Drive', 'drive_url', course && course.drive_url, 'input', true, 1000);
        var actions = node('div', 'og-dashboard-course-admin-actions');
        var save = node('button', 'og-dashboard-download', 'Enregistrer'); save.type = 'submit';
        var cancel = node('button', 'og-dashboard-download', 'Annuler'); cancel.type = 'button';
        cancel.addEventListener('click', function () { courseAdminForm.hidden = true; });
        actions.append(save, cancel); courseAdminForm.append(actions);
        courseAdminForm.hidden = false; coursesNode.prepend(courseAdminForm);
        courseAdminForm.querySelector('[name="title"]').focus();
    }
    function saveCourseAdminForm(event) {
        event.preventDefault();
        if (dashboardMode !== 'admin' || !courseAdminForm) return;
        var form = courseAdminForm;
        var payload = {
            title: form.querySelector('[name="title"]').value.trim(),
            category: form.querySelector('[name="category"]').value.trim(),
            description: form.querySelector('[name="description"]').value.trim(),
            drive_url: form.querySelector('[name="drive_url"]').value.trim()
        };
        if (!payload.title || !payload.category || !safeDriveUrl(payload.drive_url)) {
            setStatus('Renseignez le titre, la catégorie et un lien Google Drive valide.', true); return;
        }
        var id = form.dataset.id;
        api('guide_course_catalog' + (id ? '?id=eq.' + encodeURIComponent(id) : ''), {
            method: id ? 'PATCH' : 'POST', prefer: 'return=representation', body: payload
        }).then(function () { form.hidden = true; return loadCourseCatalog(); })
          .catch(function (error) { setStatus('Enregistrement impossible : ' + (error.message || ''), true); });
    }
    function deleteCourseAdmin(course) {
        if (dashboardMode !== 'admin' || !window.confirm('Supprimer définitivement « ' + course.title + ' » de la bibliothèque et du Module 2.1 candidat ?')) return;
        function archiveProposal(proposalId) {
            return api('guide_document_proposals?id=eq.' + encodeURIComponent(proposalId), {
                method: 'PATCH', prefer: 'return=minimal',
                body: { status: 'rejected', admin_note: 'Cours retiré de la bibliothèque Officier Guide.' }
            });
        }
        function proposalCategory(proposal) {
            var description = String(proposal.description || '');
            var match = description.match(/^Catégorie : ([^\\n]*)/);
            return match ? match[1].trim() : 'Cours Officier Guide';
        }
        var proposalId = String(course.id || '').indexOf('proposal-') === 0
            ? String(course.id).slice('proposal-'.length) : '';
        var removeFromCatalog = proposalId
            ? Promise.resolve()
            : api('guide_course_catalog?id=eq.' + encodeURIComponent(course.id), { method: 'DELETE' });
        var removeProposal = proposalId
            ? archiveProposal(proposalId)
            : api('guide_document_proposals?select=id,title,category,description&category=in.%28%22Cours%20Officier%20Guide%22%2C%22Proposition%20Officier%20Guide%22%29&status=eq.approved')
                .then(function (proposals) {
                    var match = (Array.isArray(proposals) ? proposals : []).find(function (proposal) {
                        return String(proposal.title || '').trim().toLocaleLowerCase('fr') ===
                            String(course.title || '').trim().toLocaleLowerCase('fr') &&
                            proposalCategory(proposal).toLocaleLowerCase('fr') ===
                            String(course.category || '').trim().toLocaleLowerCase('fr');
                    });
                    return match ? archiveProposal(match.id) : null;
                });
        Promise.resolve().then(function () {
            return removeProposal.then(function () { return removeFromCatalog; });
        }).then(function () {
            setStatus('Cours supprimé de la bibliothèque et retiré des cours validés du Module 2.1.');
            document.dispatchEvent(new CustomEvent('doctrine:content-updated', { detail: { moduleId: '2' } }));
            return loadCourseCatalog();
        }).catch(function (error) {
            setStatus('Suppression impossible : ' + (error.message || ''), true);
        });
    }
    function loadCourseCatalog() {
        // Le catalogue admin/OG et les cours validés dans Module 2.1 doivent
        // alimenter la même bibliothèque. On fusionne les deux sources sans doublon.
        return Promise.allSettled([
            api('guide_course_catalog?select=id,title,category,description,drive_url&order=category.asc,title.asc'),
            api('guide_document_proposals?select=id,title,category,description,drive_url,status,created_at&category=in.%28%22Cours%20Officier%20Guide%22%2C%22Proposition%20Officier%20Guide%22%29&status=eq.approved&order=created_at.asc')
        ]).then(function (results) {
            var catalogRows = results[0].status === 'fulfilled' && Array.isArray(results[0].value)
                ? results[0].value : [];
            var approvedRows = results[1].status === 'fulfilled' && Array.isArray(results[1].value)
                ? results[1].value : [];
            var merged = catalogRows.slice();
            var seen = Object.create(null);
            merged.forEach(function (course) {
                var key = [course.title, course.category].map(function (value) {
                    return String(value || '').trim().toLocaleLowerCase('fr');
                }).join('|');
                seen[key] = true;
            });
            approvedRows.forEach(function (proposal) {
                var description = String(proposal.description || '');
                var categoryMatch = description.match(/^Catégorie : ([^\\n]*)/);
                var category = categoryMatch ? categoryMatch[1].trim() : (proposal.category || 'Cours Officier Guide');
                var courseDescription = categoryMatch
                    ? description.slice(categoryMatch[0].length).replace(/^\\s*/, '') : description;
                var key = [proposal.title, category].map(function (value) {
                    return String(value || '').trim().toLocaleLowerCase('fr');
                }).join('|');
                if (seen[key]) return;
                seen[key] = true;
                merged.push({
                    id: 'proposal-' + proposal.id,
                    title: proposal.title,
                    category: category,
                    description: courseDescription,
                    drive_url: proposal.drive_url || ''
                });
            });
            courses = merged;
            renderCourses();
            if (results[0].status === 'rejected') {
                setStatus('Catalogue des cours indisponible : ' + (results[0].reason.message || ''), true);
            } else if (results[1].status === 'rejected') {
                console.warn('Cours validés du Module 2.1 non fusionnés dans la bibliothèque.', results[1].reason);
            }
        });
    }
    function loadCourseProposals() {
        if (!courseProposalList || dashboardMode !== 'admin') return;
        api('guide_document_proposals?select=id,title,category,description,status,admin_note,created_at,uploaded_file_path,original_filename,file_size&category=in.%28%22Cours%20Officier%20Guide%22%2C%22Proposition%20Officier%20Guide%22%29&order=created_at.asc')
            .then(function (rows) {
                var pendingCount = rows.filter(function (proposal) { return proposal.status === 'pending'; }).length;
                setAdminQueueCount('propositions', pendingCount);
                courseProposalList.replaceChildren();
                var heading = node('h3', '', 'Propositions de cours des Officiers Guides');
                heading.tabIndex = -1;
                courseProposalList.append(heading);
                if (!rows.length) {
                    if (courseProposalArea) courseProposalArea.hidden = true;
                    var empty = node('div', 'og-dashboard-course-proposals-empty');
                    empty.setAttribute('role', 'status');
                    empty.append(node('strong', 'og-dashboard-course-proposals-empty-count', '0'));
                    var emptyText = node('div', 'og-dashboard-course-proposals-empty-text');
                    emptyText.append(node('p', 'og-dashboard-muted', 'Aucune proposition reçue pour le moment.'));
                    emptyText.append(node('p', 'og-dashboard-muted', 'Les prochaines demandes des Officiers Guides apparaîtront ici.'));
                    empty.append(emptyText);
                    courseProposalList.append(empty);
                    return;
                }
                if (courseProposalArea) courseProposalArea.hidden = false;
                rows.forEach(function (proposal) {
                    var card = node('article', 'og-dashboard-course-proposal');
                    var proposedDescription = String(proposal.description || '');
                    var categoryMatch = proposedDescription.match(/^Catégorie : ([^\n]*)/);
                    var proposedCategory = categoryMatch ? categoryMatch[1].trim() : (proposal.category || 'Cours Officier Guide');
                    var courseDescription = categoryMatch ? proposedDescription.slice(categoryMatch[0].length).replace(/^\s*/, '') : proposedDescription;
                    card.append(node('strong', '', proposal.title), node('p', '', courseDescription || 'Aucune description.'));
                    if (proposal.uploaded_file_path) {
                        var attachmentButton = node('button', 'og-dashboard-download',
                            'Télécharger la pièce jointe' + (proposal.original_filename ? ' : ' + proposal.original_filename : ''));
                        attachmentButton.type = 'button';
                        attachmentButton.addEventListener('click', async function () {
                            attachmentButton.disabled = true;
                            try {
                                var safeFilename = String(proposal.original_filename || 'document-cours').replace(/[\\/]/g, '_');
                                var signed = await storageApi('object/sign/guide-document-proposals/' +
                                    proposal.uploaded_file_path.split('/').map(encodeURIComponent).join('/'), {
                                    method: 'POST', body: { expiresIn: 300, download: safeFilename }
                                });
                                var signedUrl = signed.signedURL || signed.signedUrl;
                                if (!signedUrl) throw new Error('Lien sécurisé indisponible.');
                                var downloadLink = node('a');
                                downloadLink.href = relativeStorageUrl(signedUrl);
                                downloadLink.download = safeFilename;
                                downloadLink.rel = 'noopener noreferrer';
                                downloadLink.style.display = 'none';
                                document.body.append(downloadLink);
                                downloadLink.click();
                                downloadLink.remove();
                            } catch (error) {
                                setStatus('Téléchargement de la pièce jointe impossible : ' + (error.message || error), true);
                            } finally { attachmentButton.disabled = false; }
                        });
                        card.append(attachmentButton);
                        if (proposal.file_size) card.append(node('p', 'og-dashboard-muted',
                            Math.max(1, Math.round(proposal.file_size / 1024)) + ' Ko'));
                    }
                    card.append(node('p', 'og-dashboard-muted', 'Statut : ' + (proposal.status === 'approved' ? 'Validée' : proposal.status === 'rejected' ? 'Refusée' : 'En attente')));
                    if (proposal.status === 'pending') {
                        var categoryLabel = node('label', 'og-dashboard-course-admin-field', 'Catégorie du cours');
                        var categoryInput = node('input'); categoryInput.value = proposedCategory; categoryInput.required = true; categoryLabel.append(categoryInput);
                        var urlLabel = node('label', 'og-dashboard-course-admin-field', 'Lien Google Drive à publier');
                        var url = node('input'); url.type = 'url'; url.required = true; url.placeholder = 'https://drive.google.com/...'; urlLabel.append(url);
                        var noteLabel = node('label', 'og-dashboard-course-admin-field', 'Commentaire à l’Officier Guide');
                        var note = node('textarea'); note.rows = 2; note.maxLength = 1000; noteLabel.append(note);
                        var approve = node('button', 'og-dashboard-download', 'Valider et ajouter au catalogue'); approve.type = 'button';
                        approve.addEventListener('click', function () {
                            if (!safeDriveUrl(url.value)) { setStatus('Lien Google Drive invalide.', true); return; }
                            approve.disabled = true;
                            api('guide_course_catalog', { method: 'POST', prefer: 'return=minimal', body: {
                                title: proposal.title, category: categoryInput.value.trim(), description: courseDescription, drive_url: url.value.trim()
                            }}).then(function () {
                                return api('guide_document_proposals?id=eq.' + encodeURIComponent(proposal.id), {
                                    method: 'PATCH', prefer: 'return=minimal', body: { status: 'approved', drive_url: url.value.trim(), admin_note: note.value.trim() }
                                });
                            }).then(function () { return Promise.all([loadCourseCatalog(), loadCourseProposals()]); })
                              .catch(function (error) { setStatus('Validation impossible : ' + (error.message || ''), true); approve.disabled = false; });
                        });
                        var reject = node('button', 'og-dashboard-download', 'Refuser'); reject.type = 'button';
                        reject.addEventListener('click', function () {
                            if (!window.confirm('Refuser cette proposition de cours ?')) return;
                            api('guide_document_proposals?id=eq.' + encodeURIComponent(proposal.id), {
                                method: 'PATCH', prefer: 'return=minimal', body: { status: 'rejected', admin_note: note.value.trim() }
                            }).then(loadCourseProposals).catch(function (error) { setStatus(error.message || 'Refus impossible.', true); });
                        });
                        card.append(categoryLabel, urlLabel, noteLabel, approve, reject);
                    } else if (proposal.admin_note) card.append(node('p', '', proposal.admin_note));
                    courseProposalList.append(card);
                });
            }).catch(function (error) {
                setAdminQueueCount('propositions', null);
                if (courseProposalArea) courseProposalArea.hidden = false;
                courseProposalList.replaceChildren();
                courseProposalList.append(node('h3', '', 'Propositions de cours des Officiers Guides'));
                courseProposalList.append(node('p', 'og-dashboard-muted',
                    'Lecture indisponible : ' + (error.message || 'vérifiez la connexion.')));
            });
    }
    function renderCourses() {
        coursesNode.replaceChildren();
        if (dashboardMode === 'admin') {
            var toolbar = node('div', 'og-dashboard-course-admin-tools');
            var add = node('button', 'og-dashboard-download', '+ Ajouter un cours');
            add.type = 'button'; add.addEventListener('click', function () { openCourseAdminForm(null); });
            toolbar.append(add); coursesNode.append(toolbar);
            courseProposalList = node('section', 'og-dashboard-course-proposals');
            courseProposalList.append(node('h3', '', 'Propositions de cours des Officiers Guides'));
        }
        var groups = Object.create(null);
        courses.forEach(function (course) { var category = course.category || 'Autres ressources'; (groups[category] || (groups[category] = [])).push(course); });
        var categories = Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
        if (!categories.length) coursesNode.append(node('p', 'og-dashboard-empty', 'Aucun support dans le catalogue.'));
        categories.forEach(function (category) {
            var group = node('details', 'og-dashboard-course-group');
            var summary = node('summary', 'og-dashboard-accordion-title');
            summary.append(node('span', '', category), node('span', 'og-dashboard-count', groups[category].length + ' supports'));
            group.append(summary);
            groups[category].forEach(function (course) {
                var item = node('article', 'og-dashboard-course');
                var copy = node('div', 'og-dashboard-course-copy');
                copy.append(node('h4', '', course.title || 'Support sans titre'));
                if (course.description) copy.append(node('p', '', course.description));
                var actions = node('div', 'og-dashboard-course-actions');
                var isFolder = isDriveFolderUrl(course.drive_url);
                var link = node('a', 'og-dashboard-download og-dashboard-course-download', isFolder ? 'Ouvrir le dossier' : 'Télécharger');
                link.href = isFolder ? safeDriveUrl(course.drive_url) : driveDownload(course.drive_url);
                link.target = '_blank'; link.rel = 'noopener noreferrer';
                if (!link.href || !safeDriveUrl(course.drive_url)) { link.removeAttribute('href'); link.setAttribute('aria-disabled', 'true'); link.textContent = 'Lien indisponible'; }
                actions.append(link);
                if (dashboardMode === 'admin') {
                    var adminActions = node('div', 'og-dashboard-course-admin-actions');
                    var edit = node('button', 'og-dashboard-download og-dashboard-course-admin-action', 'Modifier'); edit.type = 'button';
                    edit.addEventListener('click', function () { openCourseAdminForm(course); });
                    var remove = node('button', 'og-dashboard-download og-dashboard-course-admin-action', 'Supprimer'); remove.type = 'button';
                    remove.addEventListener('click', function () { deleteCourseAdmin(course); });
                    adminActions.append(edit, remove);
                    actions.append(adminActions);
                }
                item.append(copy, actions); group.append(item);
            });
            coursesNode.append(group);
        });
        if (dashboardMode === 'admin') {
            if (courseProposalArea) courseProposalArea.replaceChildren(courseProposalList);
            loadCourseProposals();
        }
    }
    function load() {
        if (loading) return;
        loading = true;
        setStatus('Actualisation de votre espace…');
        var candidateRequest = api('rpc/get_guide_candidate_dashboard', {
            method: 'POST', body: { p_candidate_id: null }
        });
        var courseRequest = api('guide_course_catalog?select=id,title,category,description,drive_url&order=category.asc,title.asc');
        var candidateCodesRequest = dashboardMode === 'admin' ? candidateRequest.then(function (payload) {
            var ids = (payload.candidates || []).map(function (item) { return item.candidate && item.candidate.id; }).filter(Boolean);
            if (!ids.length) return [];
            return api('rpc/get_admin_candidate_guide_codes', { method: 'POST', body: { p_candidate_ids: ids } });
        }) : Promise.resolve([]);
        var idsRequest = candidateRequest.then(function (payload) {
            return (payload.candidates || []).map(function (candidate) {
                return candidate.candidate && candidate.candidate.id;
            }).filter(Boolean);
        });
        var profileYearsRequest = dashboardMode === 'admin' ? idsRequest.then(function (ids) {
            if (!ids.length) return [];
            return api('profiles?select=id,annee&id=in.(' + ids.map(encodeURIComponent).join(',') + ')');
        }) : Promise.resolve([]);
        // Le rappel à 15 jours reste géré par son automatisation existante.
        // Ici, on lit uniquement les rappels effectivement envoyés pour décider du rouge à 17 jours.
        var inactivityEmailsRequest = dashboardMode === 'admin' ? idsRequest.then(function (ids) {
            if (!ids.length) return [];
            return api('rpc/get_admin_current_inactivity_reminder_dates', { method: 'POST', body: {} }).then(function (reminders) { return (Array.isArray(reminders) ? reminders : []).map(function (reminder) { return Object.assign({ status: 'sent' }, reminder); }); });
        }) : Promise.resolve([]);
        var progressRequest = candidateRequest.then(function (payload) {
            return extractModuleProgressEvents(payload);
        });
        var odsSubmissionsRequest = candidateRequest.then(function (payload) {
            var odsIds = (payload.candidates || []).filter(function (candidate) {
                return candidateContestInfo(candidate.candidate || {}).key === 'ODS';
            }).map(function (candidate) { return candidate.candidate && candidate.candidate.id; }).filter(Boolean);
            if (!odsIds.length) return [];
            return api('doctrine_submissions?select=id,user_id,type_document,version_number,original_filename,dossier_ref,created_at,evaluation_status&concours=eq.ODS&type_document=in.(cv,synthese,question_associee)&user_id=in.(' +
                odsIds.map(encodeURIComponent).join(',') + ')&order=created_at.desc&limit=1000');
        });
        var odsTrackingRequest = candidateRequest.then(function (payload) {
            var odsIds = (payload.candidates || []).filter(function (candidate) {
                return candidateContestInfo(candidate.candidate || {}).key === 'ODS';
            }).map(function (candidate) { return candidate.candidate && candidate.candidate.id; }).filter(Boolean);
            if (!odsIds.length) return [];
            return api('candidate_admission_tracking?select=candidate_id,ods_progress,ods_pillars&candidate_id=in.(' +
                odsIds.map(encodeURIComponent).join(',') + ')');
        });
        var cvRequest = idsRequest.then(function (ids) {
            if (!ids.length) return [];
            return api('doctrine_candidate_cvs?select=candidate_id,storage_path,original_filename,uploaded_at,downloaded_at,downloaded_by&candidate_id=in.(' +
                ids.map(encodeURIComponent).join(',') + ')&order=uploaded_at.desc');
        });
        var reviewRequest = candidateRequest.then(function (payload) {
            var submissionIds = (payload.candidates || []).reduce(function (all, candidate) {
                return all.concat((candidate.doctrine && candidate.doctrine.submissions || [])
                    .map(function (submission) { return submission.id; }).filter(Boolean));
            }, []);
            if (!submissionIds.length) return [];
            return api('fiche_reviews?select=submission_id,guide_id,grade,form_grade,content_grade,status,comment,rubric_scores,jury_checklist,reviewed_at,form_observations,form_evidence,rubric_observations,rubric_evidence&submission_id=in.(' +
                submissionIds.map(encodeURIComponent).join(',') + ')');
        });
        var blockedAccountsRequest = dashboardMode === 'admin'
            ? api('rpc/get_admin_blocked_accounts', { method: 'POST', body: {} })
            : Promise.resolve(null);
        var cohortAssignmentsRequest = dashboardMode === 'admin'
            ? api('rpc/get_admin_candidate_cohorts', { method: 'POST', body: {} })
            : Promise.resolve([]);
        Promise.allSettled([candidateRequest, courseRequest, progressRequest, cvRequest, reviewRequest, blockedAccountsRequest, inactivityEmailsRequest, cohortAssignmentsRequest, profileYearsRequest, odsTrackingRequest, odsSubmissionsRequest, candidateCodesRequest]).then(function (results) {
            if (results[0].status === 'fulfilled') {
                candidates = Array.isArray(results[0].value.candidates) ? results[0].value.candidates : [];
            } else {
                candidates = [];
                setStatus('Suivi candidats indisponible : ' + results[0].reason.message, true);
            }
            if (dashboardMode === 'admin') {
                if (results[11] && results[11].status === 'fulfilled' && Array.isArray(results[11].value)) {
                    var candidateCodesById = new Map(results[11].value.map(function (row) {
                        return [String(row.candidate_id), String(row.code || '')];
                    }));
                    candidates.forEach(function (candidate) {
                        var identity = candidate.candidate || {};
                        identity.guideCode = candidateCodesById.get(String(identity.id || '')) || null;
                    });
                } else {
                    candidates.forEach(function (candidate) { if (candidate.candidate) candidate.candidate.guideCode = null; });
                    console.warn('Codes de rattachement non disponibles :', results[11] && results[11].reason);
                }
                if (results[8] && results[8].status === 'fulfilled' && Array.isArray(results[8].value)) {
                    var yearsByCandidate = new Map(results[8].value.map(function (profile) {
                        return [String(profile.id), Number(profile.annee) || null];
                    }));
                    candidates.forEach(function (candidate) {
                        var identity = candidate.candidate || {};
                        identity.annee = yearsByCandidate.get(String(identity.id || '')) || null;
                    });
                } else {
                    console.warn('Années des candidats indisponibles :', results[8] && results[8].reason);
                    candidates.forEach(function (candidate) {
                        if (candidate.candidate) candidate.candidate.annee = null;
                    });
                }
                var blockedStatusKnown = results[5] && results[5].status === 'fulfilled' && Array.isArray(results[5].value);
                var blockedIds = new Set(blockedStatusKnown ? results[5].value.map(function (row) {
                    return String(row.user_id || row.id || '');
                }) : []);
                candidates.forEach(function (candidate) {
                    var identity = candidate.candidate || {};
                    identity.blockedStatusKnown = blockedStatusKnown;
                    identity.blocked = blockedStatusKnown && blockedIds.has(String(identity.id || ''));
                });
                if (!blockedStatusKnown) {
                    console.warn('Statut de blocage des comptes indisponible.', results[5] && results[5].reason);
                }
                if (results[6] && results[6].status === 'fulfilled') {
                    var sentRemindersByUser = new Map();
                    (Array.isArray(results[6].value) ? results[6].value : []).forEach(function (reminder) {
                        var userId = String(reminder.user_id || '');
                        if (userId && !sentRemindersByUser.has(userId)) sentRemindersByUser.set(userId, reminder);
                    });
                    candidates.forEach(function (candidate) {
                        var userId = String(candidate.candidate && candidate.candidate.id || '');
                        candidate.qcmInactivityEmail = sentRemindersByUser.get(userId) || null;
                    });
                } else {
                    candidates.forEach(function (candidate) { candidate.qcmInactivityEmail = null; });
                    console.warn('Historique des rappels QCM indisponible : aucun pseudo ne sera coloré sur cette base.',
                        results[6] && results[6].reason);
                }
                adminCohortAssignments = results[7] && results[7].status === 'fulfilled' && Array.isArray(results[7].value)
                    ? results[7].value : [];
                if (!adminCohortAssignments.length && results[7] && results[7].status === 'rejected') {
                    console.warn('Répartition des cohortes indisponible :', results[7].reason);
                }
            }
            if (results[4].status === 'fulfilled') {
                var structuredRows = Array.isArray(results[4].value) ? results[4].value : [];
                var structuredReviews = new Map();
                structuredRows.forEach(function (review) {
                    var key = String(review.submission_id);
                    if (!structuredReviews.has(key)) structuredReviews.set(key, []);
                    structuredReviews.get(key).push(review);
                });
                candidates.forEach(function (candidate) {
                    (candidate.doctrine && candidate.doctrine.submissions || []).forEach(function (submission) {
                        var rows = structuredReviews.get(String(submission.id)) || [];
                        var reviews = Array.isArray(submission.reviews) ? submission.reviews : [];
                        if (!reviews.length && rows.length) {
                            submission.reviews = rows.slice();
                            reviews = submission.reviews;
                        } else {
                            reviews.forEach(function (review) {
                                var structured = rows.find(function (row) {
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
                        submission.rubricFeedbackLoaded = rows.length > 0 || reviews.length === 0;
                    });
                });
                var incompleteReviews = candidates.some(function (candidate) {
                    return (candidate.doctrine && candidate.doctrine.submissions || []).some(function (submission) {
                        return submission.rubricFeedbackLoaded !== true;
                    });
                });
                if (incompleteReviews) {
                    setStatus('Certaines évaluations BM4 n’ont pas pu être relues intégralement. Leur modification est bloquée pour protéger les observations existantes.', true);
                }
            } else {
                candidates.forEach(function (candidate) {
                    (candidate.doctrine && candidate.doctrine.submissions || []).forEach(function (submission) {
                        submission.rubricFeedbackLoaded = false;
                    });
                });
                console.warn('Chargement des observations structurées BM4 indisponible.', results[4].reason);
                setStatus('Impossible de relire les observations BM4. Les évaluations sont temporairement verrouillées pour éviter tout écrasement.', true);
            }
            if (results[1].status === 'fulfilled') {
                courses = Array.isArray(results[1].value) ? results[1].value : [];
            } else {
                courses = [];
                setStatus('Supports pédagogiques indisponibles : ' + results[1].reason.message, true);
            }
            moduleEventsAvailable = results[2].status === 'fulfilled';
            var progressEvents = moduleEventsAvailable && Array.isArray(results[2].value) ? results[2].value : [];
            cvStatusAvailable = results[3].status === 'fulfilled';
            candidateCvs = Object.create(null);
            if (cvStatusAvailable) {
                (Array.isArray(results[3].value) ? results[3].value : []).forEach(function (cv) {
                    candidateCvs[cv.candidate_id] = cv;
                });
            }
            odsSubmissionsAvailable = results[10] && results[10].status === 'fulfilled';
            odsSubmissions = odsSubmissionsAvailable && Array.isArray(results[10].value) ? results[10].value : [];
            var odsTrackingAvailable = results[9] && results[9].status === 'fulfilled';
            var odsTrackingByCandidate = new Map();
            if (odsTrackingAvailable && Array.isArray(results[9].value)) {
                results[9].value.forEach(function (row) {
                    odsTrackingByCandidate.set(String(row.candidate_id), {
                        progress: row.ods_progress || {}, pillars: row.ods_pillars || {}
                    });
                });
            }
            candidates.forEach(function (candidate) {
                candidate.doctrine = candidate.doctrine || {};
                candidate.doctrine.progress_events = progressEvents.filter(function (event) {
                    return event.user_id === candidate.candidate.id;
                });
                if (candidateContestInfo(candidate.candidate || {}).key === 'ODS') {
                    candidate.odsTracking = odsTrackingByCandidate.get(String(candidate.candidate.id)) || {};
                    candidate.odsTrackingAvailable = odsTrackingAvailable;
                }
            });
            if (!odsTrackingAvailable) console.warn('Suivi ODS indisponible : vérifiez la migration ods_guide_tracking.');
            renderMetrics();
            renderCourses();
            loadExerciseLibraries();
            if (results.every(function (result) { return result.status === 'fulfilled'; })) {
                setStatus('');
            } else if (results[2].status === 'rejected') {
                setStatus('Suivi des modules indisponible : ' + results[2].reason.message, true);
            }
        }).finally(function () { loading = false; });
    }
    function refreshProgressEvents() {
        if (progressRefreshInFlight || !root || root.hidden || !candidates.length || !auth()) return Promise.resolve();
        var ids = candidates.map(function (candidate) {
            return candidate.candidate && candidate.candidate.id;
        }).filter(Boolean);
        if (!ids.length) return Promise.resolve();
        progressRefreshInFlight = true;
        return api('rpc/get_guide_candidate_dashboard', {
            method: 'POST', body: { p_candidate_id: null }
        }).then(function (payload) {
            var rows = extractModuleProgressEvents(payload);
            candidates.forEach(function (candidate) {
                candidate.doctrine = candidate.doctrine || {};
                candidate.doctrine.progress_events = rows.filter(function (event) {
                    return String(event.user_id) === String(candidate.candidate && candidate.candidate.id);
                });
            });
            moduleEventsAvailable = true;
            // Mettre à jour les indicateurs déjà affichés sans reconstruire les fiches
            // (les accordéons ouverts, formulaires et évaluations restent intacts).
            if (root && !root.hidden) {
                document.querySelectorAll('.og-dashboard-module-progress').forEach(function (section) {
                    var candidate = candidates.find(function (item) {
                        return String(item.candidate && item.candidate.id) === section.dataset.candidateId;
                    });
                    if (!candidate) return;
                    section.querySelectorAll('.og-dashboard-module-item').forEach(function (item) {
                        var status = moduleState(candidate, item.dataset.moduleId);
                        var pill = item.querySelector('.og-dashboard-pill');
                        if (!pill) return;
                        pill.className = 'og-dashboard-pill ' + status.className;
                        pill.textContent = status.label;
                    });
                });
            }
        }).catch(function (error) {
            // Une panne ponctuelle ne remplace pas les données déjà affichées.
            console.warn('Actualisation automatique de la progression indisponible.', error);
        }).finally(function () {
            progressRefreshInFlight = false;
        });
    }
    function startProgressRefresh() {
        stopProgressRefresh();
        progressRefreshTimer = window.setInterval(refreshProgressEvents, 15000);
        document.addEventListener('visibilitychange', handleProgressVisibility);
    }
    function stopProgressRefresh() {
        if (progressRefreshTimer !== null) {
            window.clearInterval(progressRefreshTimer);
            progressRefreshTimer = null;
        }
        document.removeEventListener('visibilitychange', handleProgressVisibility);
    }
    function handleProgressVisibility() {
        if (document.visibilityState === 'visible' && root && !root.hidden) refreshProgressEvents();
    }
    function close() {
        stopProgressRefresh();
        if (root) root.hidden = true;
        document.body.classList.remove('og-dashboard-open');
        if (trigger && trigger.isConnected && !trigger.hidden) trigger.focus();
    }
    function build() {
        // Reconstruire le panneau si l'on passe du mode OG au mode Admin ou inversement.
        if (root && root.dataset.dashboardMode === dashboardMode) return;
        if (root) {
            root.remove();
            root = null;
        }
        root = node('section', 'og-dashboard-overlay');
        root.dataset.dashboardMode = dashboardMode;
        root.id = 'guideDashboard';
        root.hidden = true;
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-labelledby', 'guideDashboardTitle');
        var panel = node('div', 'og-dashboard-panel');
        var header = node('header', 'og-dashboard-header');
        if (dashboardMode === 'admin') header.classList.add('og-dashboard-admin-header');
        var intro = node('div', 'og-dashboard-intro');
        intro.append(node('p', 'og-dashboard-kicker', 'DOCTRINE / ACCOMPAGNEMENT PÉDAGOGIQUE'));
        dashboardTitleNode = node('h2', '', dashboardMode === 'admin' ? 'Espace Administrateur' : '');
        dashboardTitleNode.id = 'guideDashboardTitle';
        if (dashboardMode === 'guide') {
            var guideBanner = node('img', 'og-dashboard-banner');
            guideBanner.src = 'espace-officier-guide.jpg';
            guideBanner.alt = 'Espace Officier Guide';
            guideBanner.decoding = 'async';
            dashboardTitleNode.append(guideBanner);
        }
        dashboardSubtitleNode = node('p', 'og-dashboard-subtitle', dashboardMode === 'admin' ? 'Tous les candidats, leurs suivis et les ressources pédagogiques.' : 'Votre cohorte, vos suivis et vos supports.');
        intro.append(dashboardTitleNode, dashboardSubtitleNode);
        var closeButton = node('button', 'og-dashboard-close', 'Fermer');
        closeButton.type = 'button';
        closeButton.addEventListener('click', close);
        header.append(intro, closeButton);
        panel.append(header);
        adminQueueNode = null;
        adminQueueValues = Object.create(null);
        var libraryGrid;
        if (dashboardMode === 'admin') {
            adminQueueValues = { attention: null, ai: null, cv: null, retex: null, signalements: null, propositions: null };
            adminQueueNode = node('section', 'og-dashboard-admin-queue');
            adminQueueNode.setAttribute('aria-label', 'Actions administrateur à traiter');
            panel.append(adminQueueNode);
            renderAdminQueue();
        }
        metricsNode = node('div', 'og-dashboard-metrics');
        if (dashboardMode === 'admin') metricsNode.id = 'ogAdminOverview';
        panel.append(metricsNode);
        libraryGrid = node('div', 'og-dashboard-pedagogical-libraries');
        if (dashboardMode === 'admin') libraryGrid.id = 'ogAdminLibraries';
        var courseSection = node('section', 'og-dashboard-library-entry');
        var courseToggle = node('button', 'og-dashboard-library-entry-toggle', 'BIBLIOTHÈQUE DES SUPPORTS OFFICIER GUIDE');
        courseToggle.type = 'button';
        courseToggle.setAttribute('aria-expanded', 'false');
        var courseContent = node('div', 'og-dashboard-library-entry-content');
        courseContent.hidden = true;
        courseToggle.addEventListener('click', function () {
            var expanded = courseToggle.getAttribute('aria-expanded') !== 'true';
            courseToggle.setAttribute('aria-expanded', String(expanded));
            courseContent.hidden = !expanded;
            if (expanded) {
                exerciseToggle.setAttribute('aria-expanded', 'false');
                exerciseContent.hidden = true;
            }
        });
        courseSection.append(courseToggle,
            node('p', 'og-dashboard-muted', '7 catégories · Supports consultables et téléchargeables.'));
        coursesNode = node('div', 'og-dashboard-courses');
        courseContent.append(coursesNode);
        courseSection.append(courseContent);
        var exerciseSection = node('section', 'og-dashboard-library-entry og-dashboard-exercise-library-entry');
        exerciseSection.id = 'ogExerciseLibraryEntry';
        exerciseLibraryEntryNode = exerciseSection;
        exerciseSection.hidden = true;
        var exerciseToggle = node('button', 'og-dashboard-library-entry-toggle', 'BIBLIOTHÈQUE DES DOSSIERS D’EXERCICES ET CORRECTIONS');
        exerciseToggle.type = 'button';
        exerciseToggle.setAttribute('aria-expanded', 'false');
        var exerciseContent = node('div', 'og-dashboard-library-entry-content');
        exerciseContent.hidden = true;
        exerciseToggle.addEventListener('click', function () {
            var expanded = exerciseToggle.getAttribute('aria-expanded') !== 'true';
            exerciseToggle.setAttribute('aria-expanded', String(expanded));
            exerciseContent.hidden = !expanded;
            if (expanded) {
                courseToggle.setAttribute('aria-expanded', 'false');
                courseContent.hidden = true;
            }
        });
        exerciseSection.append(exerciseToggle,
            node('p', 'og-dashboard-muted', '4 niveaux BM4 · Parcours ODS distinct · Exercices et corrections publiés, consultables et téléchargeables.'));
        exerciseLibraryNode = node('div', 'og-dashboard-library');
        exerciseContent.append(exerciseLibraryNode);
        exerciseSection.append(exerciseContent);
        // La bibliothèque des supports OG est commune aux espaces Officier Guide et Administrateur.
        // Les commandes d'ajout, de modification et de suppression restent réservées à l'administrateur.
        libraryGrid.append(courseSection, exerciseSection);

        // Carte de proposition documentaire, placée sous les deux bibliothèques.
        // Aucune ressource du Module 2.1 n'est affichée dans cet espace.
        var proposalEntry = node('section', 'og-dashboard-library-entry module2-og-entry');
        var proposalToggle = node('button', 'og-dashboard-library-entry-toggle', 'PROPOSITION DE DOCUMENTS À AJOUTER POUR LES CANDIDATS');
        proposalToggle.type = 'button';
        proposalToggle.setAttribute('aria-expanded', 'false');
        var proposalContent = node('div', 'og-dashboard-library-entry-content module2-og-content');
        proposalContent.hidden = true;
        proposalToggle.addEventListener('click', function () {
            var expanded = proposalToggle.getAttribute('aria-expanded') !== 'true';
            proposalToggle.setAttribute('aria-expanded', String(expanded));
            proposalContent.hidden = !expanded;
            if (expanded) {
                loadModule2OwnProposals();
                loadApprovedModule2Documents();
            }
        });
        proposalEntry.append(proposalToggle,
            node('p', 'og-dashboard-muted', 'Proposez de nouveaux documents pour les candidats et suivez leur traitement par l’administrateur.'));
        var proposalPanel = node('div', 'module2-og-panel');
        proposalPanel.append(node('h3', '', 'Proposition de documents à ajouter pour les candidats'));
        proposalPanel.append(node('p', 'og-dashboard-muted', 'Les documents proposés sont examinés par l’administrateur, qui ajoute le lien documentaire et décide de leur publication.'));
        var proposalForm = node('form', 'module2-og-form');
        function proposalField(labelText, tagName, required, maxLength) {
            var label = node('label', '', labelText);
            var control = node(tagName);
            control.required = !!required;
            if (maxLength) control.maxLength = maxLength;
            if (tagName === 'textarea') control.rows = 3;
            label.append(control);
            proposalForm.append(label);
            return control;
        }
        var proposalTitle = proposalField('Titre du document', 'input', true, 160);
        var proposalFileLabel = node('label', '', 'Joindre un document (PDF, TXT ou PPT — 20 Mo maximum)');
        var proposalFile = node('input');
        proposalFile.type = 'file';
        proposalFile.accept = '.pdf,.txt,.ppt,application/pdf,text/plain,application/vnd.ms-powerpoint';
        proposalFileLabel.append(proposalFile);
        proposalForm.append(proposalFileLabel);
        var proposalSubmit = node('button', 'og-dashboard-download', 'Envoyer la proposition');
        proposalSubmit.type = 'submit';
        var proposalFormStatus = node('p', 'module2-og-status');
        proposalFormStatus.setAttribute('role', 'status');
        proposalForm.append(proposalSubmit, proposalFormStatus);

        function uploadProposalAttachment(file) {
            var extension = file.name.split('.').pop().toLowerCase();
            var mimeTypes = {
                pdf: 'application/pdf',
                txt: 'text/plain',
                ppt: 'application/vnd.ms-powerpoint'
            };
            if (!Object.prototype.hasOwnProperty.call(mimeTypes, extension)) {
                return Promise.reject(new Error('Format refusé. Choisissez un fichier .pdf, .txt ou .ppt.'));
            }
            if (!file.size || file.size > 20 * 1024 * 1024) {
                return Promise.reject(new Error('Le fichier doit peser moins de 20 Mo.'));
            }
            return auth().jeton().then(function (token) {
                var claims = token && decodeClaims(token);
                if (!claims || !claims.sub) throw new Error('Identifiant Officier Guide indisponible.');
                var safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-120);
                var path = claims.sub + '/' + Date.now() + '-' + safeName;
                return fetch(auth().url.replace(/\/$/, '') + '/storage/v1/object/guide-document-proposals/' +
                    path.split('/').map(encodeURIComponent).join('/'), {
                    method: 'POST',
                    headers: {
                        apikey: auth().key,
                        Authorization: 'Bearer ' + token,
                        'Content-Type': mimeTypes[extension],
                        'x-upsert': 'false',
                        'cache-control': '3600'
                    },
                    body: file
                }).then(function (response) {
                    return response.json().catch(function () { return {}; }).then(function (payload) {
                        if (!response.ok) throw new Error(payload.message || payload.error || 'Téléversement impossible.');
                        return { path: path, mime: mimeTypes[extension] };
                    });
                });
            });
        }

        proposalForm.addEventListener('submit', function (event) {
            event.preventDefault();
            if (!proposalForm.reportValidity()) return;
            var file = proposalFile.files && proposalFile.files[0];
            proposalSubmit.disabled = true;
            proposalFormStatus.textContent = file ? 'Téléversement du document puis envoi de la proposition…' : 'Envoi de la proposition…';
            var uploadedPath = null;
            var upload = file ? uploadProposalAttachment(file).then(function (result) {
                uploadedPath = result.path;
                return result;
            }) : Promise.resolve(null);
            upload.then(function (attachment) {
                return api('guide_document_proposals', { method: 'POST', prefer: 'return=minimal', body: {
                    title: proposalTitle.value.trim(),
                    category: 'Proposition Officier Guide',
                    description: '',
                    uploaded_file_path: attachment ? attachment.path : null,
                    original_filename: attachment ? file.name.slice(0, 255) : null,
                    file_size: attachment ? file.size : null,
                    mime_type: attachment ? attachment.mime : null
                }});
            }).then(function () {
                proposalForm.reset();
                proposalFormStatus.textContent = 'Proposition transmise à l’administrateur.';
                loadModule2OwnProposals();
            }).catch(function (error) {
                proposalFormStatus.textContent = error.message || 'Envoi impossible.';
                if (uploadedPath) {
                    auth().jeton().then(function (token) {
                        return fetch(auth().url.replace(/\/$/, '') + '/storage/v1/object/guide-document-proposals/' +
                            uploadedPath.split('/').map(encodeURIComponent).join('/'), {
                            method: 'DELETE',
                            headers: { apikey: auth().key, Authorization: 'Bearer ' + token }
                        });
                    }).catch(function () {});
                }
            }).finally(function () { proposalSubmit.disabled = false; });
        });
        var approvedDocuments = node('div', 'module2-og-approved-documents');
        var approvedDocumentsStatus = node('p', 'module2-og-status');
        proposalPanel.append(node('h4', '', 'Documents validés et disponibles'), approvedDocuments, approvedDocumentsStatus);
        function loadApprovedModule2Documents() {
            api('guide_document_proposals?select=id,title,category,description,drive_url,uploaded_file_path,original_filename,mime_type,status&status=eq.approved&order=created_at.asc')
                .then(function (rows) {
                    approvedDocuments.replaceChildren();
                    if (!rows.length) {
                        approvedDocumentsStatus.textContent = 'Aucun document complémentaire validé.';
                        return;
                    }
                    rows.forEach(function (row) {
                        var item = node('article', 'module2-og-approved-item');
                        item.append(node('strong', '', row.title),
                            node('span', 'module2-document-category', row.category || 'Document complémentaire'));
                        if (row.description) item.append(node('p', 'og-dashboard-muted', row.description));
                        var link = node('button', 'og-dashboard-download', 'Ouvrir le document');
                        link.type = 'button';
                        link.addEventListener('click', function () {
                            link.disabled = true;
                            var ouvrir = row.uploaded_file_path
                                ? auth().jeton().then(function (token) {
                                    if (!token) throw new Error('Session expirée. Reconnectez-vous.');
                                    var path = row.uploaded_file_path.split('/').map(encodeURIComponent).join('/');
                                    return fetch(auth().url.replace(/\/$/, '') + '/storage/v1/object/sign/guide-document-proposals/' + path, {
                                        method: 'POST',
                                        headers: { apikey: auth().key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ expiresIn: 300 })
                                    });
                                }).then(function (response) {
                                    return response.json().catch(function () { return {}; }).then(function (payload) {
                                        if (!response.ok) throw new Error(payload.message || payload.error || 'Accès au document refusé.');
                                        var signed = payload.signedURL || payload.signedUrl;
                                        if (!signed) throw new Error('Lien sécurisé indisponible.');
                                        if (!window.DoctrineViewer || !window.DoctrineViewer.openSignedDocument) throw new Error('Visionneuse documentaire indisponible.');
                                        return window.DoctrineViewer.openSignedDocument(new URL(signed, auth().url.replace(/\/$/, '') + '/').href,
                                            row.original_filename || row.title, row.mime_type || '', '2');
                                    });
                                })
                                : row.drive_url && window.DoctrineViewer && window.DoctrineViewer.openDrive
                                    ? window.DoctrineViewer.openDrive(row.drive_url, row.title, '2')
                                    : Promise.reject(new Error('Aucun fichier associé à ce document.'));
                            Promise.resolve(ouvrir).catch(function (error) {
                                approvedDocumentsStatus.textContent = error.message || 'Ouverture du document impossible.';
                            }).finally(function () { link.disabled = false; });
                        });
                        item.append(link);
                        approvedDocuments.append(item);
                    });
                    approvedDocumentsStatus.textContent = rows.length + ' document(s) validé(s).';
                }).catch(function (error) {
                    approvedDocumentsStatus.textContent = error.message || 'Chargement des documents validés impossible.';
                });
        }
        var ownProposals = node('ul', 'module2-og-own-list');
        var ownStatus = node('p', 'module2-og-status');
        ownStatus.setAttribute('role', 'status');
        proposalPanel.append(node('h4', '', 'Suivi de mes propositions'), proposalForm, ownProposals, ownStatus);
        proposalContent.append(proposalPanel);
        proposalEntry.append(proposalContent);
        function loadModule2OwnProposals() {
            api('guide_document_proposals?select=id,title,category,status,admin_note,created_at,original_filename&order=created_at.desc')
                .then(function (rows) {
                    ownProposals.replaceChildren();
                    if (!rows.length) {
                        ownStatus.textContent = 'Aucune proposition enregistrée.';
                        return;
                    }
                    rows.forEach(function (row) {
                        var item = node('li', '', row.title + ' — ' + row.category + ' — ' +
                            (row.status === 'approved' ? 'Validée' : row.status === 'rejected' ? 'Refusée' : 'En attente'));
                        if (row.original_filename) item.append(node('p', '', 'Pièce jointe : ' + row.original_filename));
                        if (row.admin_note) item.append(node('p', '', row.admin_note));
                        ownProposals.append(item);
                    });
                    ownStatus.textContent = '';
                }).catch(function (error) {
                    ownStatus.textContent = error.message || 'Chargement du suivi impossible.';
                });
        }
        if (dashboardMode !== 'admin') libraryGrid.append(proposalEntry);

        panel.append(libraryGrid);
        courseProposalArea = dashboardMode === 'admin' ? node('div', 'og-dashboard-course-proposal-area') : null;
        if (courseProposalArea) { courseProposalArea.id = 'ogAdminProposals'; courseProposalArea.hidden = true; }
        if (courseProposalArea) panel.append(courseProposalArea);
        statusNode = node('p', 'og-dashboard-status');
        statusNode.setAttribute('role', 'status');
        statusNode.setAttribute('aria-live', 'polite');
        panel.append(statusNode);
        // Afficher immédiatement les fonctions de pilotage, même si la cohorte est vide
        // ou si les requêtes de données sont encore en cours. Les compteurs seront
        // recalculés après le chargement, sans conditionner l'accès aux actions.
        renderMetrics();
        root.append(panel);
        root.addEventListener('click', function (event) { if (event.target === root) close(); });
        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && root && !root.hidden) close();
        });
        document.body.append(root);
    }
    function openAdminDashboard() {
        if (root && !root.hidden && dashboardMode === 'admin') return Promise.resolve(true);
        // Construire le panneau avant d'écrire son statut : statusNode n'existe
        // pas encore au premier accès depuis le bouton Admin ANC de QCM-MAJOR.
        dashboardMode = 'admin';
        build();
        if (dashboardTitleNode) dashboardTitleNode.textContent = 'Espace Administrateur';
        if (dashboardSubtitleNode) dashboardSubtitleNode.textContent = 'Tous les candidats, leurs suivis et les ressources pédagogiques.';
        root.hidden = false;
        document.body.classList.add('og-dashboard-open');
        setStatus('Vérification des droits administrateur…');
        return adminAccess().then(function (allowed) {
            if (!allowed) {
                setStatus('Accès administrateur refusé. Vérifiez que le compte QCM-MAJOR possède le rôle administrateur dans les métadonnées Supabase.', true);
                return false;
            }
            trigger = null;
            startProgressRefresh();
            load();
            loadExerciseLibraries();
            return true;
        }).catch(function (error) {
            console.error('Ouverture de l’espace Administrateur impossible.', error);
            setStatus('Impossible de vérifier les droits administrateur : ' + (error.message || 'erreur de connexion Supabase'), true);
            return false;
        });
    }
    function updateTrigger() {
        var section = document.getElementById('corpusPreface');
        if (!section || !section.parentNode) return;
        var item = document.getElementById('guideDashboardNav');
        if (!item) {
            item = node('div', 'og-guide-entry-card');
            item.id = 'guideDashboardNav';
            item.hidden = true;
            var button = node('button', 'og-guide-entry-button');
            button.type = 'button';
            button.setAttribute('aria-label', 'Espace Officier Guide');
            var buttonBanner = node('img', 'og-guide-entry-banner');
            buttonBanner.src = 'espace-officier-guide.jpg?v=20261128-5';
            buttonBanner.alt = 'Espace Officier Guide';
            buttonBanner.decoding = 'async';
            button.append(buttonBanner);
            button.addEventListener('click', function () {
                // Le contrôle est répété au clic : un candidat ne peut pas ouvrir
                // le tableau de bord même si l'élément a été rendu visible par erreur.
                button.disabled = true;
                guideAccess().then(function (allowed) {
                    button.disabled = false;
                    if (allowed !== true) {
                        item.hidden = true;
                        if (root && !root.hidden) close();
                        return;
                    }
                    dashboardMode = 'guide';
                    trigger = button;
                    build();
                    // Conserver la bannière image construite dans build() : ne pas remplacer son contenu par du texte.
                    if (dashboardTitleNode) dashboardTitleNode.setAttribute('aria-label', 'Espace Officier Guide');
                    if (dashboardSubtitleNode) dashboardSubtitleNode.textContent = 'Votre cohorte, vos suivis et vos supports.';
                    root.hidden = false;
                    document.body.classList.add('og-dashboard-open');
                    startProgressRefresh();
                    load();
                    loadExerciseLibraries();
                }).catch(function () {
                    button.disabled = false;
                    item.hidden = true;
                    if (root && !root.hidden) close();
                });
            });
            item.append(button);
            section.parentNode.insertBefore(item, section);
        }
        // Masquer immédiatement à chaque initialisation/changement de session.
        // La carte ne réapparaît qu'après validation du rôle ET de la spécialité OG.
        item.hidden = true;
        if (root && !root.hidden) close();
        guideAccess().then(function (allowed) {
            var isOG = allowed === true;
            item.hidden = !isOG;
            // À l'arrivée dans l'Armoire, ouvrir directement l'espace OG après
            // validation du rôle sécurisé ET de profiles.speciality = OG.
            // Le même flux fonctionne sur mobile et ordinateur, sans dépendre
            // d'une taille d'écran ni d'une action supplémentaire.
            if (isOG && (!root || root.hidden)) {
                var launchButton = item.querySelector('.og-guide-entry-button');
                if (launchButton && !launchButton.disabled) launchButton.click();
            }
            // Un compte administrateur n'est pas nécessairement Officier Guide :
            // ne jamais fermer son tableau de bord lors du contrôle OG indépendant.
            if (!isOG && dashboardMode !== 'admin' && root && !root.hidden) close();
        }).catch(function () {
            item.hidden = true;
            if (dashboardMode !== 'admin' && root && !root.hidden) close();
        });
    }
    function adminLaunchRequested() {
        try { return new URLSearchParams(window.location.search).get('admin') === '1'; }
        catch (_) { return false; }
    }
    function init() {
        document.addEventListener('doctrine:admin-dashboard', openAdminDashboard);
        updateTrigger();
        applyGuideModuleVisibility();
        document.addEventListener('doctrine:login', function () {
            updateTrigger();
            applyGuideModuleVisibility();
            // À chaque connexion, un compte portant le rôle administrateur
            // arrive directement sur son espace, sans passer par l'accueil.
            if (adminLaunchRequested() || (auth() && auth().estAdmin())) openAdminDashboard();
        });
        // Ouvrir aussi le tableau de bord si la session administrateur était
        // déjà restaurée avant l'initialisation de cet écran. Le paramètre
        // admin=1 reste pris en charge pour le bouton ADMIN ANC de QCM-MAJOR.
        // La validation définitive des droits reste effectuée par adminAccess() côté serveur.
        if (adminLaunchRequested() || (auth() && auth().estAdmin())) openAdminDashboard();
        document.addEventListener('doctrine:logout', function () {
            stopProgressRefresh();
            if (root) root.hidden = true;
            var item = document.getElementById('guideDashboardNav');
            if (item) item.hidden = true;
            setGuideModulesHidden(false);
            document.body.classList.remove('og-guide-entry-only');
            var progressionCard = document.querySelector('.study-dashboard');
            if (progressionCard) progressionCard.hidden = false;
        });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();