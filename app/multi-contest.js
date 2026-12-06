(function () {
    'use strict';

    var labels = {
        BM4: {
            brand: 'ANC / RÉSEAU OPÉRATIONNEL / BM4 — ÉDITION 2027',
            title: 'Corpus de Préparation au BM4 - Édition 2027',
            modules: [
                'Mod. 1 : Institutionnel', 'Mod. 2 : Doctrine', 'Mod. 3 : Rédaction',
                'Mod. 4 : Corrections', 'Mod. 5 : QCM', 'Mod. 6 : Admission',
                'Mod. 7 : Retex et Signalements'
            ]
        },
        ODS: {
            brand: 'ANC / RÉSEAU OPÉRATIONNEL / CONCOURS ODS (COA - CTA) — ÉDITION 2027',
            title: 'Concours ODS COA / CTA — ANC, édition 2027',
            modules: [
                'Mod. 1 : Institutionnel ODS', 'Mod. 2 : Doctrine & méthode',
                'Mod. 3 : Écrits ODS', 'Mod. 4 : Copies & corrections',
                'Mod. 5 : Dossier RAEP', 'Mod. 6 : Oral & sport',
                'Mod. 7 : RETEX'
            ]
        }
    };

    var headings = {
        BM4: [
            'MODULE 1 : LE CADRE INSTITUTIONNEL & RETEX',
            'MODULE 2 : BASE DOCUMENTAIRE & CADRE DOCTRINAL',
            'MODULE 3 : EXERCICES DE RÉDACTION',
            "MODULE 4 : PROPOSITIONS DE CORRECTION (L'ANALYSE)",
            'MODULE 5 : ENTRAÎNEMENT INTENSIF AU QCM DOCTRINAL',
            "MODULE 6 : PRÉPARATION À L'ADMISSION (L'ORAL & SPORT)",
            'MODULE 7 : RETEX ET SIGNALEMENTS'
        ],
        ODS: [
            'MODULE 1 : CADRE INSTITUTIONNEL & RETEX ODS',
            'MODULE 2 : BASE DOCUMENTAIRE & MÉTHODOLOGIE ODS',
            'MODULE 3 : EXERCICES ÉCRITS ODS',
            'MODULE 4 : CORRIGÉS & DÉPÔT DES COPIES',
            'MODULE 5 : DOSSIER RAEP, CV & LETTRE DE MOTIVATION',
            'MODULE 6 : ADMISSION — ORAL 50 MIN & SPORT CCPG',
            'MODULE 7 : RETEX & SIGNALEMENTS'
        ]
    };

    function setStatus(message) {
        var status = document.getElementById('contestProfileStatus');
        if (!status) {
            status = document.createElement('p');
            status.id = 'contestProfileStatus';
            status.className = 'status-chip';
            status.setAttribute('role', 'status');
            status.setAttribute('aria-live', 'polite');
            document.querySelector('.app-utility-bar')?.appendChild(status);
        }
        status.textContent = message;
        status.hidden = !message;
    }

    function setBm4MethodologyHidden(element, isOds) {
        element.hidden = isOds;
        element.classList.toggle('ods-bm4-methodology-hidden', isOds);
    }

    function updateModule2MethodologyVisibility(modal, isOds) {
        var content = modal.querySelector('.modal-content');
        if (!content) return;

        var markedSection = content.querySelector('[data-module2-bm4-section="2.2"]');
        if (markedSection) {
            setBm4MethodologyHidden(markedSection, isOds);
            return;
        }

        var moduleBody = content.querySelector('.mod-body[data-mod="2"]');
        if (!moduleBody) return;
        var driveIds = [
            '1utq1-TQPjo7u06JCXSUwkCOx0BUKJGwF',
            '1bBU1tVmsDlqOytDa5cntRUmcvP1mQ2mv'
        ];
        var heading = Array.from(moduleBody.querySelectorAll('strong, b, h1, h2, h3, h4, h5, h6, p')).find(function (element) {
            return element.textContent.trim().replace(/\s+/g, ' ').toLocaleLowerCase() === '2.2. référentiels méthodologiques';
        });
        if (heading) {
            var section = heading.parentElement;
            while (section && section !== moduleBody) {
                var containsBothDocuments = driveIds.every(function (driveId) {
                    return section.querySelector('a[href*="' + driveId + '"]');
                });
                if (containsBothDocuments) {
                    setBm4MethodologyHidden(section, isOds);
                    return;
                }
                section = section.parentElement;
            }
            var headingRow = heading.closest('p, h1, h2, h3, h4, h5, h6') || heading;
            setBm4MethodologyHidden(headingRow, isOds);
        }

        driveIds.forEach(function (driveId) {
            var link = moduleBody.querySelector('a[href*="' + driveId + '"]');
            var row = link && (link.closest('.dossier-item') || link.closest('li') || link);
            if (row) setBm4MethodologyHidden(row, isOds);
        });
    }

    function observeModule2Content() {
        var moduleBody = document.querySelector('#modal-module2 .mod-body[data-mod="2"]');
        if (!moduleBody || !window.MutationObserver) return;

        new window.MutationObserver(function () {
            if (window.ANC_CONCOURS !== 'ODS') return;
            var modal = document.getElementById('modal-module2');
            if (modal) updateModule2MethodologyVisibility(modal, true);
        }).observe(moduleBody, { childList: true, subtree: true });
    }

    function toggleBm4Children(modal, contest) {
        var content = modal.querySelector('.modal-content');
        if (!content) return;
        var moduleNumber = Number(modal.id.match(/module(\d+)/)?.[1]);
        var isOds = contest === 'ODS';
        Array.from(content.children).forEach(function (child) {
            var shared = child.matches('h2, .ods-content') ||
                (moduleNumber === 1 && child.id === 'candidateGuideCodeCard') ||
                (moduleNumber === 2 && child.matches('.mod-body')) ||
                moduleNumber === 7;
            child.hidden = contest === 'EMIA' || (isOds && !shared);
        });
        if (moduleNumber === 2) {
            updateModule2MethodologyVisibility(modal, isOds);
        }
        var odsContent = content.querySelector('.ods-content');
        if (odsContent) odsContent.hidden = !isOds;
    }

    function updateProgress(profile, isOds) {
        var dashboard = document.querySelector('.study-dashboard');
        if (!dashboard) return;
        if (!isOds) {
            dashboard.hidden = profile.concours === 'EMIA';
            return;
        }
        dashboard.hidden = false;
        var label = dashboard.querySelector('.study-progress-label');
        var text = document.getElementById('overallProgressText');
        var bar = document.getElementById('overallProgress');
        if (label) label.textContent = 'Modules ODS validés';
        if (text) text.textContent = 'Chargement de votre progression ODS…';
        if (bar) {
            bar.max = 7;
            bar.value = 0;
        }

        var auth = window.DoctrineAuth;
        auth.jeton().then(function (token) {
            if (!token) throw new Error('Session authentifiée indisponible.');
            var query = 'doctrine_progress_events?select=module_id&event_type=eq.module_completed' +
                '&concours=eq.ODS&module_id=in.(1,2,3,4,5,6,7)';
            return fetch(auth.url.replace(/\/$/, '') + '/rest/v1/' + query, {
                headers: { apikey: auth.key, Authorization: 'Bearer ' + token }
            }).then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            });
        }).then(function (rows) {
            var completed = new Set(rows.map(function (row) { return String(row.module_id); })).size;
            if (bar) bar.value = completed;
            if (text) text.textContent = completed + ' / 7 modules ODS validés';
        }).catch(function (error) {
            console.error('Chargement de la progression ODS impossible.', error);
            if (text) text.textContent = 'Progression ODS indisponible. Réessayez après avoir vérifié votre connexion.';
        });
    }

    function applyProfile(profile) {
        var contest = profile && profile.concours;
        if (!['BM4', 'ODS', 'EMIA'].includes(contest)) {
            throw new Error('Le profil ne contient pas un concours ANC valide.');
        }
        window.ANC_CONCOURS = contest;
        window.ANC_VOIE = profile.voie || null;
        window.ANC_PROFILE = profile;
        document.body.dataset.concours = contest;

        var isOds = contest === 'ODS';
        var isEmia = contest === 'EMIA';
        var corpus = document.getElementById('corpusPreface');
        var odsPreface = document.getElementById('odsPreface');
        var emiaPending = document.getElementById('emiaPending');
        if (corpus) corpus.hidden = isOds || isEmia;
        if (odsPreface) odsPreface.hidden = !isOds;
        if (emiaPending) emiaPending.hidden = !isEmia;
        document.querySelector('nav[aria-label="Modules de préparation"]')?.toggleAttribute('hidden', isEmia);

        var content = labels[contest] || labels.BM4;
        var kicker = document.querySelector('.brand-kicker');
        if (kicker) kicker.textContent = content.brand;
        document.title = content.title;
        content.modules.forEach(function (label, index) {
            var button = document.getElementById('btn-mod' + (index + 1));
            if (button) button.textContent = label;
            var heading = document.getElementById('module' + (index + 1) + '-title');
            if (heading) heading.textContent = (headings[contest] || headings.BM4)[index];
        });

        document.querySelectorAll('#modal-module1, #modal-module2, #modal-module3, #modal-module4, #modal-module5, #modal-module6, #modal-module7')
            .forEach(function (modal) { toggleBm4Children(modal, contest); });
        if (typeof window.bm4UpdateModuleLocks === 'function') window.bm4UpdateModuleLocks();
        var module1Validation = document.getElementById('chkModule1Valid');
        if (module1Validation) module1Validation.closest('div').hidden = isOds || isEmia;
        var module3Notice = document.getElementById('odsWritingDraft');
        if (module3Notice && module3Notice.dataset.wordCounterBound !== 'true') {
            module3Notice.dataset.wordCounterBound = 'true';
            module3Notice.addEventListener('input', function () {
                var count = module3Notice.value.trim().match(/\S+/g)?.length || 0;
                var output = document.getElementById('odsWordCount');
                if (output) output.textContent = count + (count === 1 ? ' mot' : ' mots');
            });
        }
        updateProgress(profile, isOds);
        document.addEventListener('doctrine:ods-work-submitted', function () {
        document.querySelectorAll('[data-document-submission]').forEach(refreshOdsSubmissionHistory);
    });
    document.querySelectorAll('[data-document-submission]').forEach(function (form) {
            if (isOds) refreshOdsSubmissionHistory(form);
        });
        document.dispatchEvent(new CustomEvent('doctrine:concours', { detail: profile }));
        if (isOds) document.querySelectorAll('[data-document-submission]').forEach(loadOdsExerciseFolders);
    }

    function loadProfile() {
        var auth = window.DoctrineAuth;
        if (!auth || typeof auth.profil !== 'function' || !auth.email()) return;
        setStatus('Chargement du concours associé à votre profil…');
        auth.profil().then(function (profile) {
            applyProfile(profile);
            setStatus('');
        }).catch(function (error) {
            console.error('Lecture du concours candidat impossible.', error);
            setStatus('Impossible de charger votre concours. Reconnectez-vous après vérification de la migration multi-concours.');
        });
    }

    function refreshOdsSubmissionHistory(form) {
        if (!form || !window.ANC_PROFILE || window.ANC_PROFILE.concours !== 'ODS') return;
        var panel = form.querySelector('.ods-version-history');
        if (!panel) {
            panel = document.createElement('details');
            panel.className = 'ods-version-history';
            var summary = document.createElement('summary');
            summary.textContent = 'Historique de mes travaux ODS';
            var list = document.createElement('div');
            list.className = 'ods-version-history-list';
            panel.append(summary, list);
            form.appendChild(panel);
        }
        var listNode = panel.querySelector('.ods-version-history-list');
        listNode.replaceChildren();
        var auth = window.DoctrineAuth;
        auth.jeton().then(function (token) {
            if (!token) throw new Error('Session expirée.');
            var query = 'doctrine_submissions?select=id,type_document,version_number,original_filename,created_at,evaluation_status' +
                '&concours=eq.ODS&user_id=eq.' + encodeURIComponent(window.ANC_PROFILE.user_id) +
                '&type_document=in.(cv,synthese,question_associee)&order=created_at.desc&limit=100';
            return fetch(auth.url.replace(/\/$/, '') + '/rest/v1/' + query, {
                headers: { apikey: auth.key, Authorization: 'Bearer ' + token }
            }).then(function (response) {
                if (!response.ok) throw new Error('Lecture de l’historique refusée (HTTP ' + response.status + ').');
                return response.json();
            });
        }).then(function (rows) {
            listNode.replaceChildren();
            var labels = { cv: 'CV ODS', synthese: 'Note de synthèse', question_associee: 'Question associée' };
            if (!Array.isArray(rows) || !rows.length) {
                var empty = document.createElement('p');
                empty.textContent = 'Aucune version déposée pour le moment.';
                listNode.appendChild(empty);
                return;
            }
            rows.forEach(function (row) {
                var item = document.createElement('p');
                var date = row.created_at && Number.isFinite(Date.parse(row.created_at))
                    ? new Date(row.created_at).toLocaleString('fr-FR') : 'Date non renseignée';
                var statusLabels = {
                    a_evaluer: 'À évaluer',
                    diagnostic_ia_termine: 'Diagnostic IA effectué',
                    a_revoir_og: 'À vérifier par l’Officier Guide',
                    valide_og: 'Validée par l’Officier Guide'
                };
                item.textContent = (labels[row.type_document] || row.type_document) +
                    (row.version_number ? ' — V' + row.version_number : '') +
                    ' · ' + date + ' · ' + (statusLabels[row.evaluation_status] || 'Déposée');
                listNode.appendChild(item);
            });
        }).catch(function (error) {
            console.warn('Historique ODS indisponible.', error);
            var warning = document.createElement('p');
            warning.textContent = 'Historique momentanément indisponible.';
            listNode.replaceChildren(warning);
        });
    }

    function syncOdsSourceFields(form) {
        var typeField = form.elements.namedItem('type_document');
        var sourceFields = form.querySelector('[data-ods-source-fields]');
        var exerciseFields = form.querySelector('[data-ods-exercise-field]');
        var exerciseSelect = form.elements.namedItem('dossier_ref');
        if (!typeField || !sourceFields) return;
        var needsSource = typeField.value === 'synthese' || typeField.value === 'question_associee';
        sourceFields.hidden = !needsSource;
        if (exerciseFields) exerciseFields.hidden = !needsSource;
        if (exerciseSelect) exerciseSelect.required = needsSource;
        var promptField = form.elements.namedItem('source_prompt');
        if (promptField) promptField.required = needsSource;
    }

    function loadOdsExerciseFolders(form) {
        var select = form && form.elements.namedItem('dossier_ref');
        if (!select || select.dataset.loaded === 'true') return;
        var auth = window.DoctrineAuth;
        if (!auth || !window.ANC_PROFILE || window.ANC_PROFILE.concours !== 'ODS') return;
        select.disabled = true;
        auth.jeton().then(function (token) {
            if (!token) throw new Error('Session expirée.');
            var url = auth.url.replace(/\/$/, '') + '/rest/v1/ods_exercise_folders?select=folder_number,title,drive_folder_id&is_published=eq.true&order=folder_number.asc.nullslast,created_at.asc';
            return fetch(url, { headers: { apikey: auth.key, Authorization: 'Bearer ' + token } }).then(function (response) {
                if (!response.ok) throw new Error('Lecture des dossiers d’exercice impossible (HTTP ' + response.status + ').');
                return response.json();
            });
        }).then(function (rows) {
            select.replaceChildren();
            var placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = 'Sélectionnez le dossier correspondant au sujet…';
            select.appendChild(placeholder);
            (Array.isArray(rows) ? rows : []).forEach(function (row) {
                if (!row.drive_folder_id || !row.title) return;
                var option = document.createElement('option');
                option.value = row.drive_folder_id;
                option.textContent = (row.folder_number ? String(row.folder_number).padStart(2, '0') + ' — ' : '') + row.title;
                select.appendChild(option);
            });
            if (select.options.length === 1) {
                placeholder.textContent = 'Aucun dossier d’exercice ODS publié';
                select.dataset.loaded = 'false';
            } else {
                select.dataset.loaded = 'true';
            }
        }).catch(function (error) {
            var option = document.createElement('option');
            option.value = '';
            option.textContent = 'Dossiers indisponibles — actualisez la page';
            select.replaceChildren(option);
            console.warn('Chargement des dossiers d’exercice ODS impossible.', error);
        }).finally(function () {
            select.disabled = false;
        });
    }

    document.querySelectorAll('[data-document-submission]').forEach(function (form) {
        var typeField = form.elements.namedItem('type_document');
        if (typeField) {
            typeField.addEventListener('change', function () { syncOdsSourceFields(form); });
            syncOdsSourceFields(form);
        }
    });

    function uploadSubmission(form) {
        var status = form.querySelector('.ods-submission-status');
        var submit = form.querySelector('[type="submit"]');
        var file = form.elements.namedItem('file').files[0];
        var type = form.elements.namedItem('type_document').value;
        var dossierRef = form.elements.namedItem('dossier_ref').value.trim();
        var sourceFileField = form.elements.namedItem('source_file');
        var sourceFile = sourceFileField && sourceFileField.files ? sourceFileField.files[0] : null;
        var sourcePromptField = form.elements.namedItem('source_prompt');
        var sourcePrompt = sourcePromptField ? sourcePromptField.value.trim() : '';
        var needsSource = type === 'synthese' || type === 'question_associee';
        if (needsSource && !dossierRef) {
            status.textContent = 'Sélectionnez le dossier d’exercice correspondant à la note de synthèse ou à la question associée.';
            return;
        }
        if (needsSource && !sourcePrompt) {
            status.textContent = 'Renseignez l’intitulé exact du sujet et la consigne intégrale de l’épreuve.';
            return;
        }
        var sourceExtension = sourceFile && sourceFile.name.match(/\.(pdf)$/i)?.[1].toLowerCase();
        if (sourceFile && (!sourceExtension || !sourceFile.size || sourceFile.size > 10 * 1024 * 1024)) {
            status.textContent = 'Le dossier source doit être un PDF non vide de 10 Mo maximum.';
            return;
        }
        var extension = file && file.name.match(/\.(pdf|docx?)$/i)?.[1].toLowerCase();
        var mime = extension === 'pdf' ? 'application/pdf' :
            extension === 'doc' ? 'application/msword' :
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
        if (['cv', 'synthese', 'question_associee'].includes(type) && extension === 'doc') {
            status.textContent = 'Pour le diagnostic IA ODS, convertissez le fichier DOC en PDF ou DOCX.';
            return;
        }
        if (!file || !extension || !file.size || file.size > 10 * 1024 * 1024) {
            status.textContent = 'Sélectionnez un PDF, DOC ou DOCX non vide de 10 Mo maximum.';
            return;
        }
        if (!window.ANC_PROFILE || window.ANC_PROFILE.concours !== 'ODS') {
            status.textContent = 'Le profil ODS n’est pas chargé. Reconnectez-vous puis réessayez.';
            return;
        }
        if (!window.crypto || typeof window.crypto.randomUUID !== 'function') {
            status.textContent = 'Le navigateur ne permet pas de générer un identifiant sécurisé pour le dépôt.';
            return;
        }
        submit.disabled = true;
        status.textContent = 'Transmission sécurisée en cours…';
        var auth = window.DoctrineAuth;
        var filePath = window.ANC_PROFILE.user_id + '/' + crypto.randomUUID() + '.' + extension;
        var sourceFilePath = sourceFile ? window.ANC_PROFILE.user_id + '/' + crypto.randomUUID() + '.pdf' : null;
        var baseUrl = auth.url.replace(/\/$/, '');
        var token;
        var uploaded = false;
        var uploadedSource = false;
        auth.jeton().then(function (value) {
            if (!value) throw new Error('Session expirée : reconnectez-vous puis réessayez.');
            token = value;
            return fetch(baseUrl + '/storage/v1/object/anc-submissions/' +
                encodeURIComponent(window.ANC_PROFILE.user_id) + '/' + encodeURIComponent(filePath.split('/')[1]), {
                method: 'POST',
                headers: {
                    apikey: auth.key,
                    Authorization: 'Bearer ' + token,
                    'Content-Type': mime,
                    'x-upsert': 'false'
                },
                body: file
            });
        }).then(function (response) {
            if (!response.ok) {
                return response.text().then(function (detail) {
                    throw new Error('Téléversement refusé (HTTP ' + response.status + '). ' + detail.slice(0, 180));
                });
            }
            uploaded = true;
            if (sourceFile && needsSource) {
                return fetch(baseUrl + '/storage/v1/object/anc-submissions/' +
                    encodeURIComponent(window.ANC_PROFILE.user_id) + '/' + encodeURIComponent(sourceFilePath.split('/')[1]), {
                    method: 'POST',
                    headers: {
                        apikey: auth.key,
                        Authorization: 'Bearer ' + token,
                        'Content-Type': 'application/pdf',
                        'x-upsert': 'false'
                    },
                    body: sourceFile
                }).then(function (sourceResponse) {
                    if (!sourceResponse.ok) {
                        return sourceResponse.text().then(function (detail) {
                            throw new Error('Téléversement du dossier source refusé (HTTP ' + sourceResponse.status + '). ' + detail.slice(0, 180));
                        });
                    }
                    uploadedSource = true;
                });
            }
        }).then(function () {
            return fetch(baseUrl + '/rest/v1/doctrine_submissions', {
                method: 'POST',
                headers: {
                    apikey: auth.key,
                    Authorization: 'Bearer ' + token,
                    'Content-Type': 'application/json',
                    Prefer: 'return=representation'
                },
                body: JSON.stringify({
                    user_id: window.ANC_PROFILE.user_id,
                    concours: 'ODS',
                    voie: window.ANC_PROFILE.voie,
                    specialite: window.ANC_PROFILE.specialite,
                    type_document: type,
                    dossier_ref: dossierRef || null,
                    file_path: filePath,
                    original_filename: file.name,
                    source_file_path: needsSource ? sourceFilePath : null,
                    source_prompt: needsSource ? (sourcePrompt || null) : null
                })
            });
        }).then(function (response) {
            if (!response.ok) {
                return response.text().then(function (detail) {
                    throw new Error('Fichier transmis mais enregistrement de suivi refusé (HTTP ' +
                        response.status + '). ' + detail.slice(0, 180));
                });
            }
            return response.json();
        }).then(function (rows) {
            var saved = Array.isArray(rows) && rows.length ? rows[0] : null;
            form.reset();
            syncOdsSourceFields(form);
            status.textContent = saved && saved.version_number
                ? 'Document transmis à votre Officier Guide — version V' + saved.version_number + '.'
                : 'Document transmis en toute sécurité à votre Officier Guide.';
            refreshOdsSubmissionHistory(form);
        }).catch(function (error) {
            console.error('Dépôt de document ODS impossible.', error);
            if (uploadedSource && token) {
                fetch(baseUrl + '/storage/v1/object/anc-submissions/' +
                    encodeURIComponent(window.ANC_PROFILE.user_id) + '/' + encodeURIComponent(sourceFilePath.split('/')[1]), {
                    method: 'DELETE',
                    headers: { apikey: auth.key, Authorization: 'Bearer ' + token }
                }).catch(function (cleanupError) {
                    console.error('Nettoyage du dossier source ODS impossible.', cleanupError);
                });
            }
            if (uploaded && token) {
                fetch(baseUrl + '/storage/v1/object/anc-submissions/' +
                    encodeURIComponent(window.ANC_PROFILE.user_id) + '/' + encodeURIComponent(filePath.split('/')[1]), {
                    method: 'DELETE',
                    headers: { apikey: auth.key, Authorization: 'Bearer ' + token }
                }).then(function (response) {
                    if (!response.ok) console.error('Nettoyage du fichier ODS incomplet.', response.status);
                }).catch(function (cleanupError) {
                    console.error('Nettoyage du fichier ODS impossible.', cleanupError);
                });
            }
            status.textContent = error.message || 'Dépôt impossible. Réessayez.';
        }).finally(function () {
            submit.disabled = false;
        });
    }

    function bindModuleCompletionButtons() {
        document.querySelectorAll('[data-ods-complete]').forEach(function (button) {
            button.addEventListener('click', function () {
                var moduleId = button.dataset.odsComplete;
                var status = document.querySelector('[data-ods-completion-status="' + moduleId + '"]');
                var auth = window.DoctrineAuth;
                if (!window.ANC_PROFILE || window.ANC_PROFILE.concours !== 'ODS') {
                    if (status) status.textContent = 'Profil ODS indisponible. Reconnectez-vous puis réessayez.';
                    return;
                }
                button.disabled = true;
                if (status) status.textContent = 'Enregistrement de la validation…';
                auth.jeton().then(function (token) {
                    if (!token) throw new Error('Session expirée : reconnectez-vous puis réessayez.');
                    return fetch(auth.url.replace(/\/$/, '') + '/rest/v1/doctrine_progress_events', {
                        method: 'POST',
                        headers: {
                            apikey: auth.key,
                            Authorization: 'Bearer ' + token,
                            'Content-Type': 'application/json',
                            Prefer: 'return=minimal'
                        },
                        body: JSON.stringify({
                            event_type: 'module_completed',
                            module_id: moduleId,
                            concours: 'ODS',
                            voie: window.ANC_PROFILE.voie
                        })
                    });
                }).then(function (response) {
                    if (!response.ok) throw new Error('Validation non synchronisée (HTTP ' + response.status + ').');
                    if (status) status.textContent = 'Module ' + moduleId + ' validé et synchronisé.';
                    updateProgress(window.ANC_PROFILE, true);
                }).catch(function (error) {
                    console.error('Validation du module ODS impossible.', error);
                    if (status) status.textContent = error.message || 'Validation impossible. Réessayez.';
                    button.disabled = false;
                });
            });
        });
    }

    document.querySelectorAll('[data-document-submission]').forEach(function (form) {
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            uploadSubmission(form);
        });
    });
    bindModuleCompletionButtons();
    document.addEventListener('doctrine:login', loadProfile);
    document.addEventListener('doctrine:logout', function () {
        window.ANC_PROFILE = null;
        document.querySelectorAll('.ods-version-history-list').forEach(function (list) {
            list.replaceChildren();
        });
        window.ANC_CONCOURS = 'BM4';
        window.ANC_VOIE = null;
        document.body.dataset.concours = 'BM4';
        setStatus('');
    });
    observeModule2Content();
    if (window.DoctrineAuth && window.DoctrineAuth.email()) loadProfile();
})();
