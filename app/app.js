const module1Key = 'module1_validated';
    const lastModuleKey = 'bm4-last-module';
function contestStorageKey(key) {
    return window.ANC_CONCOURS && window.ANC_CONCOURS !== 'BM4'
        ? 'anc-' + window.ANC_CONCOURS.toLowerCase() + '-' + key
        : key;
}
    const modulesToLock = ['btn-mod2', 'btn-mod3', 'btn-mod4', 'btn-mod5', 'btn-mod6', 'btn-mod7'];
    const moduleButtonMap = {
        module1: 'btn-mod1',
        module2: 'btn-mod2',
        module3: 'btn-mod3',
        module4: 'btn-mod4',
        module5: 'btn-mod5',
        module6: 'btn-mod6',
        module7: 'btn-mod7',
        module8: 'btn-mod8',
        'module-og': 'btn-mod-og'
    };
    const moduleOrder = Object.keys(moduleButtonMap);
    const moduleScrollPositions = new Map();
    let deferredInstallPrompt = null;
    let networkStatusTimer = null;
    let transmittedDossiers = new Set();
    let correctionAccessEventsLogged = new Set();
    let correctionGateElement = null;
    let correctionVerificationGeneration = 0;
    let qcmModuleAccess = false;
    let ogCorrectionAccess = false;
    let ogCorrectionAccessRequestId = 0;
    let candidateGuideCodeRequestId = 0;

    function isDossierDone(id) {
        const dossier = document.querySelector('.mod-body[data-mod="3"] input[data-dossier="' + id + '"]');
        return dossier?.closest('.dossier-item')?.querySelector('[data-study-status]')?.value === 'mastered';
    }

    function calculateDossierProgress(completed, total) {
        const target = Math.ceil(total / 2);
        if (!target) return 0;
        return Math.min(100, Math.round((completed / target) * 100));
    }

    function isAdminUser() {
        return !!(window.DoctrineAuth && window.DoctrineAuth.estAdmin && window.DoctrineAuth.estAdmin());
    }

    async function fetchCandidateGuideCode() {
        const auth = window.DoctrineAuth;
        if (!auth || typeof auth.jeton !== 'function') {
            throw new Error('Connexion DOCTRINE indisponible.');
        }
        const token = await auth.jeton();
        if (!token) return '';
        const response = await fetch(auth.url.replace(/\/$/, '') + '/rest/v1/rpc/get_doctrine_candidate_guide_code', {
            method: 'POST',
            headers: {
                apikey: auth.key,
                Authorization: 'Bearer ' + token,
                'Content-Type': 'application/json'
            },
            body: '{}'
        });
        const payload = await response.json().catch(function() { return null; });
        if (!response.ok) {
            throw new Error(payload && (payload.message || payload.msg) ||
                'Code candidat indisponible (HTTP ' + response.status + ').');
        }
        if (typeof payload !== 'string' || !/^[A-HJ-NP-Z2-9]{8}$/.test(payload)) {
            throw new Error('Le service a retourné un code candidat invalide.');
        }
        return payload;
    }

    function refreshCandidateGuideCode() {
        const output = document.getElementById('candidateGuideCode');
        const copyButton = document.getElementById('copyCandidateGuideCode');
        const status = document.getElementById('candidateGuideCodeStatus');
        if (!output || !copyButton) return;

        const auth = window.DoctrineAuth;
        if (isAdminUser() || (auth && typeof auth.estGuide === 'function' && auth.estGuide())) {
            output.textContent = 'Réservé aux candidats.';
            copyButton.disabled = true;
            delete copyButton.dataset.code;
            if (status) status.textContent = 'Le code personnel est réservé aux comptes candidats.';
            return;
        }

        const requestId = ++candidateGuideCodeRequestId;
        copyButton.disabled = true;
        delete copyButton.dataset.code;
        output.textContent = 'Génération de votre code…';
        if (status) status.textContent = '';
        fetchCandidateGuideCode().then(function(code) {
            if (requestId !== candidateGuideCodeRequestId) return;
            if (!code) {
                output.textContent = 'Code indisponible.';
                if (status) status.textContent = 'Connectez-vous pour afficher votre code candidat.';
                return;
            }
            output.textContent = code;
            copyButton.dataset.code = code;
            copyButton.disabled = false;
            if (status) status.textContent = '';
        }).catch(function(error) {
            if (requestId !== candidateGuideCodeRequestId) return;
            console.error('Chargement du code candidat impossible.', error);
            output.textContent = 'Code indisponible.';
            if (status) status.textContent = 'Service de code indisponible. Contactez un administrateur.';
        });
    }

    function isOgCorrectionAllowed() {
        return ogCorrectionAccess || window.__doctrineOgCorrectionAccess === true;
    }

    function afficherStatutSynchronisationProgression(message, erreur) {
        const status = document.getElementById('progressionSyncStatus');
        if (!status) return;
        status.textContent = message;
        status.hidden = !message;
        status.classList.toggle('progression-sync-error', Boolean(erreur));
    }

    function enregistrerEvenementProgression(typeEvenement, moduleId, dossierId) {
        const auth = window.DoctrineAuth;
        if (!auth || isAdminUser()) return Promise.resolve(false);

        return auth.jeton().then(function(token) {
            if (!token) throw new Error('Session authentifiée indisponible.');
            const isCompletion = typeEvenement === 'module_completed';
            const event = {
                event_type: typeEvenement,
                module_id: moduleId,
                concours: window.ANC_CONCOURS || 'BM4',
                voie: window.ANC_VOIE || null
            };
            if (dossierId !== undefined && dossierId !== null) event.dossier = Number(dossierId);
            const baseUrl = auth.url.replace(/\/$/, '');
            const endpoint = isCompletion
                ? baseUrl + '/rest/v1/rpc/verify_doctrine_module_completion'
                : baseUrl + '/rest/v1/doctrine_progress_events';
            return fetch(endpoint, {
                method: 'POST',
                headers: {
                    apikey: auth.key,
                    Authorization: 'Bearer ' + token,
                    'Content-Type': 'application/json',
                    ...(isCompletion ? {} : { Prefer: 'return=minimal' })
                },
                body: JSON.stringify(isCompletion ? { p_module_id: String(moduleId) } : event),
                keepalive: !isCompletion
            }).then(function(response) {
                if (!response.ok) {
                    return response.text().then(function(detail) {
                        throw new Error('HTTP ' + response.status + (detail ? ' : ' + detail : ''));
                    });
                }
                if (isCompletion) return response.json().then(function(result) { return result === true; });
                return true;
            });
        }).catch(function(error) {
            console.error('Échec de l’enregistrement de la progression DOCTRINE.', error);
            afficherStatutSynchronisationProgression('Étape non synchronisée. Vérifiez votre connexion puis réessayez.', true);
            return false;
        });
    }

    let module3AutoValidationRequest = null;

    function verifierValidationAutomatiqueModule3() {
        const auth = window.DoctrineAuth;
        if (!auth || isAdminUser()) return Promise.resolve(false);

        const modal = document.getElementById('modal-module3');
        const content = modal && modal.querySelector('.modal-content');
        if (!content) return Promise.resolve(false);

        let status = content.querySelector('.module3-auto-validation-status');
        if (!status) {
            status = document.createElement('p');
            status.className = 'module3-auto-validation-status';
            status.setAttribute('role', 'status');
            status.setAttribute('aria-live', 'polite');
            status.style.cssText = 'margin:28px 0 12px;padding:14px;border-left:4px solid #0b2240;background:#f8fafc;color:#334155;';
            content.appendChild(status);
        }

        let alreadyValidated = false;
        try {
            alreadyValidated = localStorage.getItem(contestStorageKey('doctrine-module3-auto-validated')) === 'true';
        } catch (error) {
            // La synchronisation serveur reste prioritaire si le stockage local est indisponible.
        }
        if (alreadyValidated) {
            status.textContent = 'Module 3 déjà validé automatiquement lors de son ouverture. Le suivi des dossiers « Fait » reste indépendant.';
            return Promise.resolve(true);
        }
        if (module3AutoValidationRequest) return module3AutoValidationRequest;

        status.textContent = 'Validation automatique du module 3 en cours…';
        module3AutoValidationRequest = enregistrerEvenementProgression('module_completed', '3').then(function(saved) {
            if (!saved) {
                status.textContent = 'La validation automatique du module 3 n’a pas été synchronisée. Fermez puis rouvrez le module après avoir vérifié votre connexion.';
                return false;
            }
            try {
                localStorage.setItem(contestStorageKey('doctrine-module3-auto-validated'), 'true');
            } catch (error) {
                // L'événement serveur est déjà enregistré.
            }
            status.textContent = 'Module 3 validé automatiquement dès son ouverture. Le suivi des dossiers « Fait » reste indépendant.';
            return true;
        }).finally(function() { module3AutoValidationRequest = null; });
        return module3AutoValidationRequest;
    }

    let module5AutoValidationRequest = null;

    function verifierValidationAutomatiqueModule5() {
        const auth = window.DoctrineAuth;
        if (!auth || isAdminUser()) return Promise.resolve(false);
        if (module5AutoValidationRequest) return module5AutoValidationRequest;
        const modal = document.getElementById('modal-module5');
        const content = modal && modal.querySelector('.modal-content');
        if (!content) return Promise.resolve(false);
        let status = content.querySelector('.module5-qcm-auto-status');
        if (!status) {
            status = document.createElement('p');
            status.className = 'module5-qcm-auto-status';
            status.setAttribute('role', 'status');
            status.setAttribute('aria-live', 'polite');
            status.style.cssText = 'margin:28px 0 12px;padding:14px;border-left:4px solid #0b2240;background:#f8fafc;color:#334155;';
            content.appendChild(status);
        }
        status.textContent = 'Vérification automatique du résultat QCM-MAJOR…';
        module5AutoValidationRequest = auth.jeton().then(function(token) {
            if (!token) throw new Error('Session candidate indisponible.');
            return fetch(auth.url.replace(/\/$/, '') + '/rest/v1/rpc/verify_qcm_module5_completion', {
                method: 'POST',
                headers: { apikey: auth.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: '{}'
            });
        }).then(function(response) {
            if (!response.ok) return response.text().then(function(detail) {
                throw new Error('Vérification QCM-MAJOR impossible (HTTP ' + response.status + ')' + (detail ? ' : ' + detail : ''));
            });
            return response.json();
        }).then(function(ready) {
            if (ready !== true) {
                status.textContent = 'Module 5 en attente : la moyenne QCM-MAJOR doit atteindre 13/20 pour valider automatiquement ce module.';
                return false;
            }
            try { localStorage.setItem('doctrine-module-completed-5', 'true'); } catch (error) {}
            status.textContent = 'Module 5 validé automatiquement : moyenne QCM-MAJOR égale ou supérieure à 13/20. Aucune validation manuelle nécessaire.';
            return true;
        }).catch(function(error) {
            console.error('Validation automatique du module 5 impossible.', error);
            status.textContent = 'La vérification automatique n’a pas abouti. Réessayez après avoir vérifié votre connexion QCM-MAJOR.';
            return false;
        }).finally(function() { module5AutoValidationRequest = null; });
        return module5AutoValidationRequest;
    }

    let module4AutoValidationRequest = null;

    function verifierValidationAutomatiqueModule4() {
        const auth = window.DoctrineAuth;
        if (!auth || isAdminUser()) return Promise.resolve(false);
        if (module4AutoValidationRequest) return module4AutoValidationRequest.then(function() {
            return verifierValidationAutomatiqueModule4();
        });
        const modal = document.getElementById('modal-module4');
        const content = modal && modal.querySelector('.modal-content');
        if (!content) return Promise.resolve(false);
        let status = content.querySelector('.module4-submissions-auto-status');
        if (!status) {
            status = document.createElement('p');
            status.className = 'module4-submissions-auto-status';
            status.setAttribute('role', 'status');
            status.setAttribute('aria-live', 'polite');
            status.style.cssText = 'margin:28px 0 12px;padding:14px;border-left:4px solid #0b2240;background:#f8fafc;color:#334155;';
            content.appendChild(status);
        }
        status.textContent = 'Vérification des fiches transmises à l’Officier Guide…';
        module4AutoValidationRequest = auth.jeton().then(function(token) {
            if (!token) throw new Error('Session candidate indisponible.');
            return fetch(auth.url.replace(/\/$/, '') + '/rest/v1/rpc/verify_doctrine_module4_completion', {
                method: 'POST',
                headers: { apikey: auth.key, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
                body: '{}'
            });
        }).then(function(response) {
            if (!response.ok) return response.text().then(function(detail) {
                throw new Error('Vérification des envois impossible (HTTP ' + response.status + ')' + (detail ? ' : ' + detail : ''));
            });
            return response.json();
        }).then(function(result) {
            const count = Number(result && result.submission_count || 0);
            if (result && result.completed === true) {
                try { localStorage.setItem('doctrine-module-completed-4', 'true'); } catch (error) {}
                status.textContent = 'Module 4 validé automatiquement : fiches transmises sur au moins 2 dossiers distincts. Aucune validation manuelle nécessaire.';
                return true;
            }
            status.textContent = 'Module 4 en attente : ' + count + ' dossier(s) transmis sur 2 requis. Transmettez vos fiches à l’Officier Guide sur un deuxième dossier distinct.';
            return false;
        }).catch(function(error) {
            console.error('Validation automatique du module 4 impossible.', error);
            status.textContent = 'La vérification automatique des envois n’a pas abouti. Réessayez après avoir vérifié votre connexion.';
            return false;
        }).finally(function() { module4AutoValidationRequest = null; });
        return module4AutoValidationRequest;
    }

    function showModule1CompletionMessage() {
        const content = document.querySelector('#modal-module1 .modal-content');
        if (!content) return;
        let notice = document.getElementById('module1CompletionMessage');
        if (!notice) {
            notice = document.createElement('section');
            notice.id = 'module1CompletionMessage';
            notice.className = 'module-completion-control';
            notice.style.cssText = 'margin:28px 0 12px;padding:16px;border:2px solid #0b2240;border-radius:8px;background:#f8fafc;';
            const text = document.createElement('p');
            text.className = 'module-completion-status';
            text.style.cssText = 'margin:0;color:#166534;font-size:.95rem;font-weight:700;';
            text.setAttribute('role', 'status');
            text.setAttribute('aria-live', 'polite');
            text.textContent = 'Module 1 validé.';
            notice.appendChild(text);
            content.appendChild(notice);
        }
        notice.hidden = false;
    }

    function ensureModuleCompletionControl(id, modal) {
        if (id !== 'module2') return;
        const content = modal.querySelector('.modal-content');
        if (!content || content.querySelector('.module-completion-control')) return;

        const number = id.replace('module', '');
        const control = document.createElement('section');
        control.className = 'module-completion-control';
        control.style.cssText = 'margin:28px 0 12px;padding:16px;border:2px solid #0b2240;border-radius:8px;background:#f8fafc;';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'module-completion-button';
        button.textContent = 'Valider la fin du module ' + number;
        button.style.cssText = 'padding:10px 16px;border:0;border-radius:6px;background:#0b2240;color:#fff;font-weight:700;cursor:pointer;';
        const status = document.createElement('p');
        status.className = 'module-completion-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        status.style.cssText = 'margin:10px 0 0;color:#334155;font-size:.9rem;';
        // Le stockage local ne constitue jamais une preuve de validation :
        // seul l'événement module_completed enregistré dans Supabase est visible par l'Officier Guide.
        status.textContent = 'Après avoir terminé les contenus de ce module, cliquez pour enregistrer la validation dans votre compte. Si une ancienne validation locale n’a pas été synchronisée, vous pouvez la renvoyer ici.';
        button.addEventListener('click', async function() {
            if (button.disabled) return;
            button.disabled = true;
            button.textContent = 'Enregistrement…';
            status.textContent = 'Synchronisation de la validation avec votre compte…';
            const saved = await enregistrerEvenementProgression('module_completed', number);
            if (!saved) {
                button.disabled = false;
                button.textContent = 'Réessayer la validation du module ' + number;
                status.textContent = 'La validation n’a pas été synchronisée. Vérifiez votre connexion puis réessayez.';
                return;
            }
            button.textContent = 'Module ' + number + ' validé';
            status.textContent = 'Validation enregistrée dans votre compte.';
        });
        control.append(button, status);
        content.appendChild(control);
    }

    // Un dossier du module 4 n'est consultable que s'il est marqué « Fait » dans le module 3 (sauf admin).
    function isDossierAvailable(id) {
        return isAdminUser() || isDossierDone(id);
    }

    window.bm4IsDossierAvailable = isDossierAvailable;

    function isModule4Unlocked() {
        if (isAdminUser()) return true;
        return Array.from(document.querySelectorAll('.mod-body[data-mod="3"] input[data-dossier]')).some(function(box) {
            return isDossierDone(box.getAttribute('data-dossier'));
        });
    }

    function canOpenModule(id) {
        if (window.ANC_CONCOURS === 'EMIA') return false;
        if (id === 'module8') {
            const guideModule8Nav = document.getElementById('guideModule8Nav');
            return Boolean(guideModule8Nav && !guideModule8Nav.hidden);
        }
        if (window.ANC_CONCOURS === 'ODS') return Object.prototype.hasOwnProperty.call(moduleButtonMap, id);
        if (qcmModuleAccess) return true;
        if (id === 'module1') return true;
        if (id === 'module-og') return true; // OG module always accessible
        if (!isModule1Unlocked()) return false;
        return id !== 'module4' || isModule4Unlocked();
    }

    function canViewCorrige(id) {
        return !!id && (
            isAdminUser() ||
            isOgCorrectionAllowed() ||
            (isDossierDone(id) && transmittedDossiers.has(String(id)))
        );
    }

    function loadOgCorrectionAccess() {
        const requestId = ++ogCorrectionAccessRequestId;
        ogCorrectionAccess = false;
        updateCorrectionAccess();
        const auth = window.DoctrineAuth;
        if (!auth || typeof auth.specialite !== 'function' || typeof auth.estGuide !== 'function') {
            return Promise.resolve();
        }
        return Promise.all([
            auth.specialite(),
            Promise.resolve().then(function() { return auth.estGuide(); })
        ]).then(function(result) {
            if (requestId !== ogCorrectionAccessRequestId) return;
            const specialty = result[0];
            const guideRoleAllowed = result[1] === true;
            // Règle stricte : rôle guide/officier_guide ET spécialité exactement « OG ».
            ogCorrectionAccess = guideRoleAllowed && specialty === 'OG';
            updateCorrectionAccess();
        }).catch(function() {
            if (requestId !== ogCorrectionAccessRequestId) return;
            ogCorrectionAccess = false;
            updateCorrectionAccess();
        });
    }

    function resetOgCorrectionAccess() {
        ogCorrectionAccessRequestId++;
        ogCorrectionAccess = false;
        updateCorrectionAccess();
    }

    function hasCorrectionAccess() {
        const rows = document.querySelectorAll('#corrigeList .dossier-item input[data-corrige]');
        return Array.from(rows).some(function(box) {
            return canViewCorrige(box.getAttribute('data-corrige'));
        });
    }

    function loadTransmittedDossiers() {
        const auth = window.DoctrineAuth;
        if (!auth || typeof auth.jeton !== 'function') return Promise.resolve();
        return auth.jeton().then(function(jeton) {
            if (!jeton) return null;
            return fetch(auth.url + '/functions/v1/doctrine-submit-fiche', {
                headers: { apikey: auth.key, Authorization: 'Bearer ' + jeton }
            });
        }).then(function(response) {
            if (!response || !response.ok) return null;
            return response.json();
        }).then(function(data) {
            if (!data || !Array.isArray(data.dossiers)) return;
            transmittedDossiers = new Set(data.dossiers.map(String));
            updateCorrectionAccess();
        }).catch(function() {});
    }

    function updateCorrectionAccess() {
        const list = document.getElementById('corrigeList');
        const accessAllowed = hasCorrectionAccess();
        if (list) {
            list.hidden = !accessAllowed;
            list.querySelectorAll('.dossier-item').forEach(function(row) {
                const box = row.querySelector('input[data-corrige]');
                row.hidden = !box || !canViewCorrige(box.getAttribute('data-corrige'));
                if (!row.hidden && box) {
                    const dossier = String(box.getAttribute('data-corrige'));
                    if (!correctionAccessEventsLogged.has(dossier)) {
                        correctionAccessEventsLogged.add(dossier);
                        enregistrerEvenementProgression('correction_accessible', '4', dossier);
                    }
                }
            });
        }
        const moduleBody = document.querySelector('.mod-body[data-mod="4"]');
        if (moduleBody) moduleBody.classList.toggle('corrections-locked', !accessAllowed);
    }

    function updateCorrectionDossierOptions() {
        const gate = correctionGateElement;
        const moduleBody = document.querySelector('.mod-body[data-mod="4"]');
        const dossierSelects = [
            gate && gate.querySelector('#correctionDossier'),
            document.getElementById('supportOralDossier')
        ].filter(Boolean);
        if (!gate || !moduleBody || !dossierSelects.length) return;

        const heading = Array.from(moduleBody.querySelectorAll('p > strong')).find(function(element) {
            return element.textContent.trim().startsWith('4.2.');
        });
        const progress = moduleBody.querySelector('#progBarMod4')?.closest('.progress-container');
        if (heading) heading.closest('p').after(gate);
        else if (progress) progress.before(gate);

        const dossiers = document.querySelectorAll('.mod-body[data-mod="3"] input[data-dossier]');
        dossierSelects.forEach(function(dossierSelect) {
            const currentValue = dossierSelect.value;
            dossierSelect.replaceChildren(new Option('Dossier rédigé dans le module 3…', ''));
            dossiers.forEach(function(box) {
                const name = box.closest('.dossier-item')?.querySelector(':scope > label > span')?.textContent.trim();
                const id = box.getAttribute('data-dossier');
                if (!name || !id || !isDossierAvailable(id)) return;
                dossierSelect.add(new Option(name, id));
            });
            dossierSelect.value = Array.from(dossierSelect.options).some(function(option) {
                return option.value === currentValue;
            }) ? currentValue : '';
            dossierSelect.disabled = dossierSelect.options.length <= 1;
        });
        updateCorrectionAccess();
    }

    document.getElementById('copyCandidateGuideCode')?.addEventListener('click', async function(event) {
        const button = event.currentTarget;
        const code = button.dataset.code;
        const status = document.getElementById('candidateGuideCodeStatus');
        if (!code) return;
        try {
            if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
                throw new Error('La copie dans le presse-papiers n’est pas disponible.');
            }
            await navigator.clipboard.writeText(code);
            if (status) status.textContent = 'Code copié.';
        } catch (error) {
            console.error('Copie du code candidat impossible.', error);
            if (status) status.textContent = 'Copie impossible. Sélectionnez le code affiché pour le copier.';
        }
    });
    document.addEventListener('doctrine:login', refreshCandidateGuideCode);
    document.addEventListener('doctrine:logout', function() {
        candidateGuideCodeRequestId++;
        const output = document.getElementById('candidateGuideCode');
        const copyButton = document.getElementById('copyCandidateGuideCode');
        const status = document.getElementById('candidateGuideCodeStatus');
        if (output) output.textContent = 'Connectez-vous pour afficher votre code.';
        if (copyButton) {
            copyButton.disabled = true;
            delete copyButton.dataset.code;
        }
        if (status) status.textContent = '';
    });
    refreshCandidateGuideCode();

    function resetCorrectionGate() {
        [
            ['correctionDossier', 'correctionFile', 'correctionFileName', 'correctionGateStatus'],
            ['supportOralDossier', 'supportOralFile', 'supportOralFileName', 'supportOralGateStatus']
        ].forEach(function(ids) {
            const dossierSelect = document.getElementById(ids[0]);
            const fileInput = document.getElementById(ids[1]);
            const fileName = document.getElementById(ids[2]);
            const status = document.getElementById(ids[3]);
            if (dossierSelect) dossierSelect.value = '';
            if (fileInput) fileInput.value = '';
            if (fileName) fileName.textContent = 'Aucun fichier sélectionné.';
            if (status) status.textContent = '';
        });
        resetCorrectionVerification();
        updateCorrectionAccess();
    }

    function resetCorrectionVerification() {
        correctionVerificationGeneration++;
        const container = document.getElementById('correctionVerification');
        if (container) container.hidden = true;
    }

    function updateCorrectionVerification(value, label) {
        const container = document.getElementById('correctionVerification');
        const progress = document.getElementById('correctionVerificationProgress');
        const text = document.getElementById('correctionVerificationLabel');
        if (!container || !progress || !text) return;
        container.hidden = false;
        progress.value = value;
        text.textContent = label + ' : ' + value + ' %';
    }

    function bindFicheSubmissionForm(config) {
        const form = document.getElementById(config.formId);
        const dossierSelect = document.getElementById(config.dossierId);
        const fileInput = document.getElementById(config.fileId);
        const fileName = document.getElementById(config.fileNameId);
        const openUploadButton = document.getElementById(config.openButtonId);
        const status = document.getElementById(config.statusId);
        if (!form || !dossierSelect || !fileInput || !fileName) return;

        if (openUploadButton) {
            openUploadButton.addEventListener('click', function() {
                if (!dossierSelect.value) {
                    if (status) status.textContent = 'Choisissez d’abord un dossier du module 3.';
                    dossierSelect.focus();
                    return;
                }
                if (status) status.textContent = '';
                fileInput.click();
            });
        }

        dossierSelect.addEventListener('change', function() {
            fileInput.value = '';
            fileName.textContent = 'Aucun fichier sélectionné.';
            if (config.validateGabarit) resetCorrectionVerification();
            updateCorrectionAccess();
        });
        fileInput.addEventListener('change', function() {
            fileName.textContent = fileInput.files && fileInput.files[0]
                ? fileInput.files[0].name
                : 'Aucun fichier sélectionné.';
            if (config.validateGabarit) resetCorrectionVerification();
        });

        form.addEventListener('submit', function(event) {
            event.preventDefault();
            const file = fileInput.files && fileInput.files[0];
            const dossierId = dossierSelect.value;
            if (!dossierId) {
                if (status) status.textContent = 'Choisissez le dossier correspondant dans le module 3.';
                dossierSelect.focus();
                return;
            }
            if (!isDossierAvailable(dossierId)) {
                updateCorrectionAccess();
                if (status) status.textContent = 'Ce dossier n’est pas marqué « Fait » dans le module 3 : terminez-le avant de transmettre votre fiche.';
                return;
            }
            if (!file || !/\.(pdf|docx?)$/i.test(file.name)) {
                if (status) status.textContent = 'Ouvrez le téléversement et choisissez un fichier PDF, DOC ou DOCX.';
                return;
            }

            const auth = window.DoctrineAuth;
            const submitButton = form.querySelector('button[type="submit"]');
            if (!auth || typeof auth.jeton !== 'function') {
                if (status) status.textContent = 'Connexion indisponible : impossible de transmettre la fiche.';
                return;
            }
            if (submitButton) submitButton.disabled = true;
            dossierSelect.disabled = true;
            if (openUploadButton) openUploadButton.disabled = true;
            if (config.validateGabarit) resetCorrectionVerification();
            const verificationGeneration = config.validateGabarit ? correctionVerificationGeneration : null;
            if (status) status.textContent = config.label + ' du dossier ' + dossierId + ' : transmission en cours…';
            const isPdf = /\.pdf$/i.test(file.name);
            let verificationProgress = null;
            if (config.validateGabarit && isPdf) {
                verificationProgress = 0;
                updateCorrectionVerification(0, 'Vérification en cours');
            }

            auth.jeton().then(function(jeton) {
                if (!jeton) throw new Error('Session expirée : reconnectez-vous.');
                const validation = config.validateGabarit && isPdf
                    ? (function() {
                        if (status) status.textContent = 'Vérification du gabarit de la fiche de proposition…';
                        if (typeof window.DoctrinePdfLoader !== 'function') {
                            throw new Error('Le lecteur PDF est indisponible. Rechargez la page.');
                        }
                        return Promise.all([import('./validate-gabarit.mjs'), window.DoctrinePdfLoader().catch(function(error) {
                            console.error('Chargement du lecteur PDF impossible', error);
                            throw new Error('Impossible de charger le lecteur PDF. Vérifiez votre connexion puis réessayez.');
                        })])
                            .then(function(values) {
                                return values[0].validateGabarit(file, auth, jeton, values[1], function(value) {
                                    verificationProgress = value;
                                    if (verificationGeneration === correctionVerificationGeneration) {
                                        updateCorrectionVerification(value, value === 100 ? 'Vérification terminée' : 'Vérification en cours');
                                    }
                                });
                            }).then(function(data) {
                                if (!data.conforme) {
                                    throw new Error('Fiche de proposition non conforme : ' + (data.error || data.message || 'utilisez le gabarit officiel.'));
                                }
                                if (status) status.textContent = 'Gabarit officiel validé (' + data.score + '%). Transmission en cours…';
                            });
                    })()
                    : Promise.resolve();
                return validation.then(function() {
                    const body = new FormData();
                    body.append('file', file);
                    body.append('dossier', dossierId);
                    body.append('submission_type', config.submissionType);
                    return fetch(auth.url + '/functions/v1/doctrine-submit-fiche', {
                        method: 'POST',
                        headers: { apikey: auth.key, Authorization: 'Bearer ' + jeton },
                        body: body
                    });
                });
            }).then(function(response) {
                return response.json().catch(function() { return {}; }).then(function(data) {
                    if (!response.ok) throw new Error(data.error || 'Envoi impossible (HTTP ' + response.status + ').');
                    if (data.recorded !== true || data.submission_type !== config.submissionType) {
                        throw new Error('Le serveur n’a pas confirmé le type de fiche enregistré. N’effectuez pas un nouvel envoi ; contactez l’administration.');
                    }
                    verifierValidationAutomatiqueModule4();
                    if (config.submissionType === 'proposition') {
                        transmittedDossiers.add(String(dossierId));
                        updateCorrectionAccess();
                    }
                    let message = config.label + ' du dossier ' + dossierId + ' transmise par e-mail et enregistrée dans le suivi.';
                    if (data.archived) message += ' PDF archivé.';
                    if (config.submissionType === 'proposition') {
                        message += canViewCorrige(dossierId)
                            ? ' Le corrigé du dossier est désormais disponible.'
                            : ' Marquez ce dossier « Fait » dans le module 3 pour afficher son corrigé.';
                    }
                    if (status) status.textContent = message + (data.warning ? ' ' + data.warning : '');
                    if (config.submissionType === 'proposition') {
                        document.querySelector('#corrigeList .dossier-item:not([hidden])')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    }
                });
            }).catch(function(error) {
                console.error('Erreur de validation ou de transmission de la fiche', error);
                if (verificationGeneration === correctionVerificationGeneration &&
                    verificationProgress !== null && verificationProgress < 100) {
                    updateCorrectionVerification(verificationProgress, 'Vérification interrompue');
                }
                if (config.submissionType === 'proposition') updateCorrectionAccess();
                if (status) status.textContent = error.message || 'Envoi impossible. Réessayez.';
            }).finally(function() {
                if (submitButton) submitButton.disabled = false;
                dossierSelect.disabled = dossierSelect.options.length <= 1;
                if (openUploadButton) openUploadButton.disabled = false;
            });
        });
    }

    function setActiveModuleButton(id) {
        Object.entries(moduleButtonMap).forEach(([moduleId, buttonId]) => {
            const button = document.getElementById(buttonId);
            if (!button) return;
            const isActive = moduleId === id;
            button.classList.toggle('is-active', isActive);
            button.setAttribute('aria-expanded', String(isActive));
        });
    }

    function getModule1State() {
        try {
            return localStorage.getItem(contestStorageKey(module1Key)) === 'true';
        } catch (error) {
            return false;
        }
    }

    function enregistrerDossierTermine(id) {
        // L'avancement des dossiers reste indépendant de la validation du module 3.
        // Le module 3 est validé une seule fois à sa première ouverture.
        enregistrerEvenementProgression('dossier_completed', '3', id);
    }

    function setModule1State(value) {
        try {
            localStorage.setItem(contestStorageKey(module1Key), String(value));
        } catch (error) {
            // localStorage may be unavailable in some contexts; ignore safely
        }
    }

    function isModule1Unlocked() {
        if (window.ANC_CONCOURS === 'ODS') return true;
        const checkbox = document.getElementById('chkModule1Valid');
        return Boolean((checkbox && checkbox.checked) || getModule1State());
    }

    function updateModuleLockUI() {
        const checkbox = document.getElementById('chkModule1Valid');
        const lockWarning = document.getElementById('lockWarning');
        const isUnlocked = isModule1Unlocked();

        if (checkbox) {
            checkbox.checked = isUnlocked;
        }

        modulesToLock.forEach(id => {
            const btn = document.getElementById(id);
            if (!btn) return;
            const moduleId = Object.keys(moduleButtonMap).find(key => moduleButtonMap[key] === id);
            const isOpenable = canOpenModule(moduleId);
            btn.disabled = !isOpenable;
            btn.style.opacity = isOpenable ? '1' : '0.5';
            btn.style.cursor = isOpenable ? 'pointer' : 'not-allowed';
            btn.style.backgroundColor = isOpenable ? '' : '#e2e8f0';
            btn.style.color = isOpenable ? '' : '#94a3b8';
            if (moduleId === 'module4') {
                btn.title = isOpenable || !isUnlocked ? '' : 'Marquez au moins un dossier « Fait » dans le module 3 pour accéder au module 4.';
            }
        });

        if (lockWarning) {
            lockWarning.style.display = isUnlocked || qcmModuleAccess ? 'none' : 'block';
        }
        updateModuleNavigation();
        updateResumeModule(getLastModule());
    }
    window.bm4UpdateModuleLocks = updateModuleLockUI;

    // Les modules verrouillés ou réservés sont ignorés par les flèches.
    function neighborModule(index, step) {
        let target = index + step;
        while (target >= 0 && target < moduleOrder.length && (
            moduleOrder[target] === 'module-og' ||
            (moduleOrder[target] === 'module4' && !canOpenModule('module4')) ||
            (moduleOrder[target] === 'module8' && !canOpenModule('module8'))
        )) {
            target += step;
        }
        return target >= 0 && target < moduleOrder.length ? moduleOrder[target] : null;
    }

    function updateModuleNavigation(activeModule) {
        moduleOrder.forEach(function(moduleId, index) {
            const modal = document.getElementById('modal-' + moduleId);
            if (!modal) return;
            const previous = modal.querySelector('.module-nav-previous');
            const next = modal.querySelector('.module-nav-next');
            const previousId = neighborModule(index, -1);
            const nextId = neighborModule(index, 1);
            if (previous) previous.disabled = !previousId || !canOpenModule(previousId);
            if (next) next.disabled = !nextId || !canOpenModule(nextId);
        });
    }

    function navigateModule(id) {
        if (id === 'module4' && window.ANC_CONCOURS !== 'ODS' && isModule1Unlocked() && !canOpenModule(id)) {
            const currentModal = Array.from(document.querySelectorAll('.modal')).find(function(item) {
                return item.style.display === 'block';
            });
            id = currentModal && currentModal.id === 'modal-module5' ? 'module3' : 'module5';
        }
        // Handle OG module navigation - should wrap around with module7
        if (id === 'module-og') {
            openModal(id);
            return;
        }
        openModal(id);
    }

    function openModal(id) {
        if (!Object.prototype.hasOwnProperty.call(moduleButtonMap, id)) return;
        if (window.ANC_CONCOURS === 'EMIA') return;
        // Réafficher les deux fiches à chaque ouverture normale du Module 7.
        // Le parcours Officier Guide masque ensuite la fiche opposée à son choix.
        if (id === 'module7') {
            ['retexCard', 'signalementCard'].forEach(function (cardId) {
                const card = document.getElementById(cardId);
                if (card) card.hidden = false;
            });
        }
        if (id === 'module4' && window.ANC_CONCOURS !== 'ODS' && isModule1Unlocked() && !canOpenModule(id)) {
            alert('Marquez au moins un dossier « Fait » dans le module 3 pour accéder au module 4.');
            return;
        }
        if (canOpenModule(id)) {
            const modal = document.getElementById('modal-' + id);
            if (!modal) return;
            const currentModal = Array.from(document.querySelectorAll('.modal')).find(function(item) {
                return item.style.display === 'block';
            });
            if (currentModal && currentModal !== modal) {
                const currentContent = currentModal.querySelector('.modal-content');
                moduleScrollPositions.set(currentModal.id, {
                    modal: currentModal.scrollTop,
                    content: currentContent ? currentContent.scrollTop : 0
                });
            }
            ensureModuleCompletionControl(id, modal);
            if (id === 'module3') verifierValidationAutomatiqueModule3();
            if (id === 'module5') verifierValidationAutomatiqueModule5();
            if (id === 'module4') verifierValidationAutomatiqueModule4();
            if (id === 'module8') {
                const guideFrame = document.getElementById('guideModule8Frame');
                if (guideFrame && !guideFrame.dataset.loaded && guideFrame.dataset.src) {
                    guideFrame.src = guideFrame.dataset.src;
                    guideFrame.dataset.loaded = 'true';
                }
            }
            document.querySelectorAll('.modal').forEach(function(item) {
                if (item !== modal) item.style.display = 'none';
            });
            if (id === 'module4') { resetCorrectionGate(); loadTransmittedDossiers(); }
            if (id === 'module1') {
                modal.querySelectorAll('.jury-accordeon').forEach(function(accordeon) {
                    accordeon.open = false;
                });
                if (getModule1State()) showModule1CompletionMessage();
            }
            modal.style.display = 'block';
            const position = moduleScrollPositions.get(modal.id);
            const content = modal.querySelector('.modal-content');
            modal.scrollTop = position ? position.modal : 0;
            if (content) content.scrollTop = position ? position.content : 0;
            setActiveModuleButton(id);
            updateModuleNavigation(id);
            const heading = modal.querySelector('h2');
            if (heading) {
                heading.setAttribute('tabindex', '-1');
                heading.focus({ preventScroll: true });
            }
            if (id !== 'module8') enregistrerEvenementProgression('module_started', id.replace('module', ''));
            try {
                localStorage.setItem(contestStorageKey(lastModuleKey), id);
            } catch (error) {
                console.warn('La reprise du dernier module ne peut pas être mémorisée.', error);
            }
            updateResumeModule(id);
        } else {
            alert("Veuillez cocher « J'ai lu l'ensemble du module » pour accéder aux suivants.");
        }
    }

    function recontrolerValidationModule5AuRetour() {
        if (qcmModuleAccess && document.visibilityState !== 'hidden') {
            verifierValidationAutomatiqueModule5();
        }
    }
    window.addEventListener('focus', recontrolerValidationModule5AuRetour);
    window.addEventListener('pageshow', recontrolerValidationModule5AuRetour);
    document.addEventListener('visibilitychange', recontrolerValidationModule5AuRetour);

    document.addEventListener('doctrine:login', function(event) {
        qcmModuleAccess = Boolean(event.detail && event.detail.accesQcm);
        verifierValidationAutomatiqueModule5();
        verifierValidationAutomatiqueModule4();
        correctionAccessEventsLogged = new Set();
        loadOgCorrectionAccess();
        updateModuleLockUI();
    });

    document.addEventListener('doctrine:guide-access-change', function(event) {
        if (!event.detail?.allowed) {
            const guideModal = document.getElementById('modal-module8');
            if (guideModal && guideModal.style.display === 'block') closeModal('module8');
        }
        updateModuleLockUI();
    });

    document.addEventListener('doctrine:logout', function() {
        qcmModuleAccess = false;
        correctionAccessEventsLogged = new Set();
        transmittedDossiers = new Set();
        resetOgCorrectionAccess();
        document.querySelectorAll('.modal').forEach(function(modal) {
            if (!canOpenModule(modal.id.replace('modal-', ''))) modal.style.display = 'none';
        });
        setActiveModuleButton(null);
        updateModuleLockUI();
    });

    function getLastModule() {
        try {
            const id = localStorage.getItem(contestStorageKey(lastModuleKey));
            return Object.prototype.hasOwnProperty.call(moduleButtonMap, id) ? id : 'module1';
        } catch (error) {
            return 'module1';
        }
    }

    function updateResumeModule(id) {
        const button = document.getElementById('resumeModuleButton');
        const description = document.getElementById('resumeModuleDescription');
        if (!button || !description) return;
        const number = id.replace('module', '');
        button.textContent = id === 'module1' && !getModule1State()
            ? 'Commencer le module 1'
            : 'Reprendre le module ' + number;
        description.textContent = id === 'module1' && !getModule1State() && !qcmModuleAccess
            ? 'Commencez par le module 1 pour débloquer la suite.'
            : 'Votre dernier module consulté : module ' + number + '.';
        updateNextModuleButton(id);
    }

    function updateNextModuleButton(id) {
        const button = document.getElementById('nextModuleButton');
        if (!button) return;
        const index = moduleOrder.indexOf(id);
        const nextId = index >= 0 ? neighborModule(index, 1) : null;
        if (!nextId || !canOpenModule(nextId)) {
            button.hidden = true;
            return;
        }
        const navButton = document.getElementById(moduleButtonMap[nextId]);
        const label = (navButton?.textContent || ('Module ' + nextId.replace('module', ''))).trim().replace(/\\s+/g, ' ');
        button.textContent = 'Accéder au ' + label + ' →';
        button.setAttribute('aria-label', 'Accéder au prochain module : ' + label);
        button.hidden = false;
    }

    window.openNextModule = function() {
        const index = moduleOrder.indexOf(getLastModule());
        const nextId = index >= 0 ? neighborModule(index, 1) : null;
        if (nextId && canOpenModule(nextId)) openModal(nextId);
    };

    function resumeLastModule() {
        let id = getLastModule();
        if (!canOpenModule(id)) id = id === 'module4' && isModule1Unlocked() ? 'module3' : 'module1';
        openModal(id);
    }

    function closeModal(id) {
        const modal = document.getElementById('modal-' + id);
        if (modal) {
            const content = modal.querySelector('.modal-content');
            moduleScrollPositions.set(modal.id, {
                modal: modal.scrollTop,
                content: content ? content.scrollTop : 0
            });
            modal.style.display = 'none';
        }
        setActiveModuleButton(null);
        const opener = document.getElementById(moduleButtonMap[id]);
        if (opener) opener.focus();
    }

    window.onclick = function (event) {
        if (event.target.classList.contains('modal')) {
            closeModal(event.target.id.replace('modal-', ''));
        }
    };

    document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape') return;
        const modal = Array.from(document.querySelectorAll('.modal')).find(function (item) {
            return item.style.display === 'block';
        });
        if (modal) closeModal(modal.id.replace('modal-', ''));
    });

    function showStatusChip(element, message, options = {}) {
        if (!element) return;

        element.textContent = message;
        element.hidden = false;
        element.classList.add('is-visible');
        element.classList.toggle('is-offline', Boolean(options.offline));
    }

    function hideStatusChip(element) {
        if (!element) return;

        element.hidden = true;
        element.textContent = '';
        element.classList.remove('is-visible', 'is-offline');
    }

    function isStandaloneMode() {
        return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    }

    function updateInstallButtonVisibility() {
        const installButton = document.getElementById('installAppButton');
        if (!installButton) return;

        const shouldShow = Boolean(deferredInstallPrompt) && !isStandaloneMode();
        installButton.hidden = !shouldShow;
        installButton.classList.toggle('is-visible', shouldShow);
    }

    function updateNetworkStatus(announceOnline = false) {
        const networkStatus = document.getElementById('networkStatus');
        if (!networkStatus) return;

        window.clearTimeout(networkStatusTimer);

        if (navigator.onLine === false) {
            showStatusChip(networkStatus, 'Mode hors ligne : les liens externes nécessitent Internet.', { offline: true });
            return;
        }

        if (announceOnline) {
            showStatusChip(networkStatus, 'Connexion rétablie.', { offline: false });
            networkStatusTimer = window.setTimeout(() => hideStatusChip(networkStatus), 3000);
            return;
        }

        hideStatusChip(networkStatus);
    }

    function canRegisterServiceWorker() {
        if (!('serviceWorker' in navigator)) {
            return false;
        }

        if (window.isSecureContext) {
            return true;
        }

        return /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/.test(window.location.hostname);
    }

    function bindInstallPromptHandlers() {
        const installButton = document.getElementById('installAppButton');
        const appUpdateStatus = document.getElementById('appUpdateStatus');

        window.addEventListener('beforeinstallprompt', function(event) {
            event.preventDefault();
            deferredInstallPrompt = event;
            updateInstallButtonVisibility();
        });

        window.addEventListener('appinstalled', function() {
            deferredInstallPrompt = null;
            updateInstallButtonVisibility();
            showStatusChip(appUpdateStatus, 'Application installée avec succès.');
            window.setTimeout(() => hideStatusChip(appUpdateStatus), 3500);
        });

        if (!installButton) return;

        installButton.addEventListener('click', async function() {
            if (!deferredInstallPrompt) {
                return;
            }

            deferredInstallPrompt.prompt();

            try {
                await deferredInstallPrompt.userChoice;
            } finally {
                deferredInstallPrompt = null;
                updateInstallButtonVisibility();
            }
        });

        updateInstallButtonVisibility();
    }

    async function registerAppServiceWorker() {
        const appUpdateStatus = document.getElementById('appUpdateStatus');

        if (!canRegisterServiceWorker()) {
            return;
        }

        try {
            const serviceWorkerUrl = new URL('sw.js', window.location.href);
            const serviceWorkerScope = new URL('./', window.location.href).pathname;
            const registration = await navigator.serviceWorker.register(serviceWorkerUrl.href, { scope: serviceWorkerScope });
            const notifyUpdateReady = function() {
                showStatusChip(appUpdateStatus, 'Une mise à jour locale est prête. Fermez puis rouvrez l’application.');
            };

            if (navigator.serviceWorker.controller) {
                let reloadedForUpdate = false;
                navigator.serviceWorker.addEventListener('controllerchange', function() {
                    if (reloadedForUpdate) return;
                    reloadedForUpdate = true;
                    window.location.reload();
                });
            }

            if (registration.waiting) {
                notifyUpdateReady();
            }

            registration.addEventListener('updatefound', function() {
                const installingWorker = registration.installing;
                if (!installingWorker) return;

                installingWorker.addEventListener('statechange', function() {
                    if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        notifyUpdateReady();
                    }
                });
            });

            navigator.serviceWorker.ready.then(function(readyRegistration) {
                readyRegistration.update().catch(function() {
                    // Ignore update polling errors safely
                });
            });
        } catch (error) {
            console.warn('Service worker non enregistré :', error);
        }
    }

    // Présente chaque partie / sous-partie des modules sous forme de carte, y compris pour le contenu publié par l'admin.
    // Rapport du jury sans document publié (lien vide) : message au lieu d'un rechargement de la page.
    document.addEventListener('click', function(event) {
        if (document.body.classList.contains('adm-on')) return;
        const link = event.target instanceof Element ? event.target.closest('.annees-jury a') : null;
        if (!link || (link.getAttribute('href') || '').trim() !== '') return;
        event.preventDefault();
        const year = link.textContent.trim();
        const container = link.closest('.annees-jury');
        const anchor = container.closest('.dossier-item') || container;
        let message = anchor.parentElement.querySelector('.jury-year-message');
        if (!message) {
            message = document.createElement('p');
            message.className = 'jury-year-message adm-ui';
            message.setAttribute('role', 'status');
            message.setAttribute('aria-live', 'polite');
            anchor.after(message);
        }
        message.textContent = 'Le rapport du jury ' + year + ' n’est pas encore publié.';
        message.hidden = false;
        clearTimeout(message.hideTimer);
        message.hideTimer = setTimeout(function() { message.hidden = true; }, 6000);
    });

    function isPartHeading(element) {
        if (element.matches('p')) {
            const first = element.firstElementChild;
            return !!first && first.tagName === 'STRONG' && /^\d\.\d\./.test(first.textContent.trim());
        }
        if (element.matches('ul')) {
            const items = element.children;
            const first = items.length === 1 ? items[0].firstElementChild : null;
            return !!first && first.tagName === 'STRONG' && /^\d\.\d\./.test(first.textContent.trim());
        }
        return false;
    }

    // Ancien contenu publié du module 5 : cartes .qcm-carte converties vers le format partie / sous-partie.
    function convertLegacyQcmCards() {
        document.querySelectorAll('.mod-body[data-mod="5"] .qcm-carte').forEach(function(card) {
            const head = card.querySelector('.qcm-carte-tete');
            const number = head && head.querySelector('.qcm-num')?.textContent.trim();
            const title = head && head.querySelector('h3')?.textContent.trim();
            const section = document.createElement('section');
            section.className = 'part-card';
            if (head && title) {
                const heading = document.createElement('p');
                const strong = document.createElement('strong');
                strong.textContent = (number ? number + '. ' : '') + title;
                heading.appendChild(strong);
                section.appendChild(heading);
                head.remove();
            }
            while (card.firstChild) section.appendChild(card.firstChild);
            card.replaceWith(section);
        });
        document.querySelectorAll('.mod-body[data-mod="5"] .qcm-cartes').forEach(function(wrapper) {
            if (!wrapper.children.length) wrapper.remove();
        });
    }

    function harmonizePartCards() {
        document.querySelectorAll('.mod-body[data-mod="1"] > ul > li, .mod-body[data-mod="2"] > div:not([hidden]), #modal-module6 .modal-list > li')
            .forEach(function(card) { card.classList.add('part-card'); });

        convertLegacyQcmCards();

        ['3', '4', '5', '7'].forEach(function(id) {
            const body = document.querySelector('.mod-body[data-mod="' + id + '"]');
            if (!body) return;
            let card = null;
            Array.from(body.children).forEach(function(child) {
                if (child.classList.contains('part-card')) { card = null; return; }
                if (isPartHeading(child)) {
                    card = document.createElement('section');
                    card.className = 'part-card';
                    child.before(card);
                }
                if (card) card.appendChild(child);
            });
        });
    }

    function setupQcmReturnLink() {
        document.addEventListener('click', function(event) {
            if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const link = event.target?.closest?.('#modal-module5 .qcm-acces a[href]');
            if (!link) return;
            if (link.protocol !== 'https:' || !['qcm-major.fr', 'www.qcm-major.fr'].includes(link.hostname)) return;
            if (window.DoctrineAuth && window.DoctrineAuth.retourQcm()) {
                event.preventDefault();
            } else {
                link.target = '_self';
            }
        });
    }

    document.addEventListener('DOMContentLoaded', function() {
        setupQcmReturnLink();
        harmonizePartCards();
        document.addEventListener('doctrine:content-updated', harmonizePartCards);
        let specialtyRows =  [...document.querySelectorAll('#modal-module6 [data-specialty-row]')];
        let specialtyMessage = document.getElementById('candidate-specialty-message');
        let specialtyPicker;
        let specialtySelect;
        let specialtyRequestId = 0;
        let candidateSpecialty = '';
        let adminSelectedSpecialty = '';

        function ensureSpecialtyPicker() {
            specialtyRows = [...document.querySelectorAll('#modal-module6 [data-specialty-row]')];
            specialtyMessage = document.getElementById('candidate-specialty-message');
            if (!specialtyMessage) return;

            const previousValue = specialtySelect?.value || adminSelectedSpecialty;
            specialtyPicker = document.getElementById('admin-specialty-picker');
            if (!specialtyPicker) {
                specialtyPicker = document.createElement('label');
                specialtyPicker.id = 'admin-specialty-picker';
                specialtyPicker.className = 'adm-ui specialty-admin-picker';
                specialtyPicker.htmlFor = 'admin-specialty-select';
                const caption = document.createElement('span');
                caption.textContent = 'Choisir la spécialité à gérer';
                specialtySelect = document.createElement('select');
                specialtySelect.id = 'admin-specialty-select';
                specialtySelect.setAttribute('aria-label', 'Choisir la spécialité à gérer');
                specialtySelect.addEventListener('change', function() {
                    adminSelectedSpecialty = specialtySelect.value;
                    refreshSpecialtyRows();
                });
                specialtyPicker.append(caption, specialtySelect);
                specialtyMessage.before(specialtyPicker);
            } else {
                specialtySelect = specialtyPicker.querySelector('select');
            }

            specialtySelect.replaceChildren(new Option('Sélectionner une spécialité', ''));
            specialtyRows.forEach(function(row) {
                const option = new Option(row.querySelector('.row-text').textContent.trim(), row.dataset.specialty);
                specialtySelect.appendChild(option);
            });
            specialtySelect.value = specialtyRows.some(function(row) {
                return row.dataset.specialty === previousValue;
            }) ? previousValue : '';
            adminSelectedSpecialty = specialtySelect.value;
        }

        function rowForSpecialty(value) {
            const aliases = { EPMS: 'EPS', MATERIEL: 'MAI', RENSEIGNEMENT: 'RENS', GENIE: 'GEN' };
            const prefix = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleUpperCase().split(/[\s\-(]/)[0];
            if (aliases[prefix]) value = aliases[prefix];
            const normalized = value.toLocaleLowerCase('fr');
            const exact = specialtyRows.find(function(row) {
                return row.dataset.specialty.toLocaleLowerCase('fr') === normalized;
            }) || specialtyRows.find(function(row) {
                const label = row.querySelector('.row-text').textContent.trim().toLocaleLowerCase('fr');
                return label === normalized || label.replace(/^[a-z]+\s*-\s*/, '') === normalized;
            });
            if (exact) return exact;

            const other = specialtyRows.find(function(row) {
                return row.dataset.specialty === 'OTHER';
            });
            if (other && value) other.querySelector('.row-text').textContent = 'Autre - ' + value;
            return other && value ? other : null;
        }

        function isAdminAccount() {
            return !!(window.DoctrineAuth && window.DoctrineAuth.estAdmin());
        }

        function refreshSpecialtyRows() {
            ensureSpecialtyPicker();
            if (!specialtyMessage) return;
            const adminMode = document.body.classList.contains('adm-on');
            const administrator = adminMode || isAdminAccount();
            const matchingRow = rowForSpecialty(administrator ? adminSelectedSpecialty : candidateSpecialty);
            specialtyRows.forEach(function(row) {
                row.hidden = row !== matchingRow;
            });
            specialtyMessage.textContent = adminMode
                ? matchingRow
                    ? ''
                    : 'Sélectionnez une spécialité pour gérer sa ressource.'
                : administrator
                    ? matchingRow
                        ? ''
                        : 'Choisissez une spécialité pour consulter ou gérer sa ressource.'
                    : matchingRow
                    ? ''
                    : candidateSpecialty
                        ? 'Aucune ressource de spécialité ne correspond à votre profil.'
                        : 'Aucune spécialité candidate n’est renseignée sur votre profil.';
        }

        function setCandidateSpecialty(specialty) {
            candidateSpecialty = String(specialty || '').trim();
            refreshSpecialtyRows();
        }

        function loadCandidateSpecialty() {
            const requestId = ++specialtyRequestId;
            if (isAdminAccount()) {
                candidateSpecialty = '';
                refreshSpecialtyRows();
                return;
            }
            candidateSpecialty = '';
            specialtyRows.forEach(function(row) { row.hidden = true; });
            specialtyMessage.textContent = 'Chargement de votre spécialité…';
            window.DoctrineAuth.specialite().then(function(specialty) {
                if (requestId === specialtyRequestId) setCandidateSpecialty(specialty);
            }).catch(function(error) {
                if (requestId !== specialtyRequestId) return;
                if (isAdminAccount()) {
                    refreshSpecialtyRows();
                } else {
                    specialtyMessage.textContent = 'Impossible de charger votre spécialité. Réessayez en vous reconnectant.';
                }
                console.error('Échec du chargement de la spécialité du candidat :', error);
            });
        }

        specialtyRows.forEach(function(row) { row.hidden = true; });
        ensureSpecialtyPicker();
        document.addEventListener('doctrine:admin-mode', refreshSpecialtyRows);
        document.addEventListener('doctrine:content-updated', function(event) {
            if (event.detail?.moduleId !== '6') return;
            refreshSpecialtyRows();
        });
        document.addEventListener('doctrine:login', function() {
            document.body.classList.toggle('admin-account', isAdminAccount());
            loadCandidateSpecialty();
        });
        document.addEventListener('doctrine:logout', function() {
            specialtyRequestId++;
            candidateSpecialty = '';
            document.body.classList.remove('admin-account');
            specialtyRows.forEach(function(row) { row.hidden = true; });
            specialtyMessage.textContent = 'Connectez-vous pour afficher votre spécialité.';
        });

        const checkbox = document.getElementById('chkModule1Valid');
        const presentationError = document.createElement('p');
        presentationError.id = 'module1PresentationError';
        presentationError.setAttribute('role', 'alert');
        presentationError.hidden = true;
        presentationError.style.cssText = 'margin:8px 0 0;color:#c0392b;font-weight:bold;';
        if (checkbox) checkbox.closest('div').after(presentationError);

        // Lien « Ouvrir » de la rubrique 1.1 (adresse lue dans le contenu courant, éventuellement modifié par l'admin).
        function presentationDriveId() {
            const heading = Array.from(document.querySelectorAll('.mod-body[data-mod="1"] strong'))
                .find(function(el) { return el.textContent.trim().startsWith('1.1.'); });
            const link = heading && heading.closest('li')?.querySelector('a[href]');
            const match = link && link.href.match(/\/(?:file|folders)\/d?\/?([\w-]{10,})/);
            return match ? match[1] : '';
        }

        // Retourne true seulement si une ouverture de la présentation est enregistrée pour ce candidat.
        function hasOpenedPresentation() {
            const auth = window.DoctrineAuth;
            if (!auth || auth.estAdmin()) return Promise.resolve(true);
            const id = presentationDriveId();
            if (!id) return Promise.resolve(true);
            return auth.jeton().then(function(token) {
                if (!token) return false;
                const query = 'doctrine_document_views?select=id&module_id=eq.1&event_type=eq.open&limit=1&document_url=like.' +
                    encodeURIComponent('*' + id + '*');
                return fetch(auth.url + '/rest/v1/' + query, {
                    headers: { apikey: auth.key, Authorization: 'Bearer ' + token }
                }).then(function(response) {
                    if (!response.ok) throw new Error('HTTP ' + response.status);
                    return response.json();
                }).then(function(rows) { return rows.length > 0; });
            });
        }

        if (checkbox) {
            checkbox.checked = getModule1State();
            checkbox.addEventListener('change', function() {
                presentationError.hidden = true;
                if (!this.checked) {
                    setModule1State(false);
                    updateModuleLockUI();
                    return;
                }
                const box = this;
                box.disabled = true;
                hasOpenedPresentation().then(function(opened) {
                    box.disabled = false;
                    if (!opened) {
                        box.checked = false;
                        presentationError.textContent = 'Vous n’avez même pas ouvert la présentation du BM4 (rubrique 1.1). Ouvrez-la avant de valider le module.';
                        presentationError.hidden = false;
                        return;
                    }
                    setModule1State(true);
                    enregistrerEvenementProgression('module_completed', '1');
                    updateModuleLockUI();
                    showModule1CompletionMessage();
                }).catch(function() {
                    box.disabled = false;
                    box.checked = false;
                    presentationError.textContent = 'Vérification impossible pour le moment (connexion ou droits). Réessayez.';
                    presentationError.hidden = false;
                });
            });
        }

        modulesToLock.forEach(id => {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.addEventListener('click', function(e) {
                if (this.disabled) {
                    alert("Veuillez cocher j'ai lu l'ensemble du module pour accéder au suivant");
                    e.stopPropagation();
                }
            });
        });

        updateModuleLockUI();
        correctionGateElement = document.getElementById('correctionGate');
        updateCorrectionAccess();
        updateCorrectionDossierOptions();

        bindFicheSubmissionForm({
            formId: 'correctionUploadForm',
            dossierId: 'correctionDossier',
            fileId: 'correctionFile',
            fileNameId: 'correctionFileName',
            openButtonId: 'openCorrectionUpload',
            statusId: 'correctionGateStatus',
            submissionType: 'proposition',
            label: 'Fiche de proposition',
            validateGabarit: true
        });
        bindFicheSubmissionForm({
            formId: 'supportOralUploadForm',
            dossierId: 'supportOralDossier',
            fileId: 'supportOralFile',
            fileNameId: 'supportOralFileName',
            openButtonId: 'openSupportOralUpload',
            statusId: 'supportOralGateStatus',
            submissionType: 'support_oral',
            label: 'Fiche support oral',
            validateGabarit: false
        });
        document.querySelector('.mod-body[data-mod="3"]')?.addEventListener('change', updateCorrectionDossierOptions);

        const module4 = document.getElementById('modal-module4');
        if (module4) {
            module4.addEventListener('click', function(event) {
                const target = event.target;
                if (!(target instanceof Element)) return;
                const link = target.closest('#corrigeList a');
                if (!link) return;
                const corrigeId = link.closest('.dossier-item')?.querySelector('input[data-corrige]')?.getAttribute('data-corrige');
                if (canViewCorrige(corrigeId)) return;
                event.preventDefault();
                const status = document.getElementById('correctionGateStatus');
                if (status) status.textContent = 'Marquez ce dossier « Fait » dans le module 3 et transmettez sa fiche pour ouvrir son corrigé.';
                document.getElementById('correctionFile')?.focus();
            });
        }
        loadTransmittedDossiers();
        document.addEventListener('doctrine:login', loadTransmittedDossiers);
        document.addEventListener('doctrine:logout', function() {
            transmittedDossiers = new Set();
            correctionAccessEventsLogged = new Set();
            updateCorrectionAccess();
        });

        const studyStatuses = [
            ['todo', 'À faire'],
            ['mastered', 'Fait']
        ];
        const corrigeStatuses = [
            ['todo', 'Non lu'],
            ['mastered', 'Lu']
        ];
        const studyGroups = [
            { attr: 'data-dossier', kind: 'dossier', legacyPrefix: 'dossier-', statuses: studyStatuses, checkedStatus: 'mastered', bar: 'progBar', text: 'progText', label: 'Avancement exercices : ' },
            { attr: 'data-corrige', kind: 'corrige', legacyPrefix: 'corrige-', statuses: corrigeStatuses, checkedStatus: 'mastered', bar: 'progBarMod4', text: 'progTextMod4', label: 'Avancement corrigés : ' }
        ];

        function studyStorageKey(kind, id, field) {
            return contestStorageKey('bm4-study-' + kind + '-' + id + '-' + field);
        }

        function readStudyValue(key) {
            try {
                return localStorage.getItem(key);
            } catch (error) {
                console.warn('Le suivi des révisions ne peut pas être lu.', error);
                return null;
            }
        }

        function saveStudyValue(key, value) {
            try {
                localStorage.setItem(key, value);
            } catch (error) {
                console.warn('Le suivi des révisions ne peut pas être enregistré.', error);
            }
        }

        function filterDossiersByDifficulty() {
            const list = document.getElementById('studyDossierList');
            const filter = document.getElementById('dossierDifficultyFilter');
            const count = document.getElementById('dossierFilterCount');
            if (!list || !filter || !count) return;

            let visible = 0;
            list.querySelectorAll(':scope > .dossier-item').forEach(function(row) {
                const stars = row.querySelector('.stars')?.textContent.match(/★/g)?.length || 0;
                const matches = !filter.value || stars === Number(filter.value);
                row.hidden = !matches;
                if (matches) visible++;
            });
            count.textContent = visible + (visible === 1 ? ' dossier affiché' : ' dossiers affichés');
        }

        function updateRecommendedDossier() {
            const list = document.getElementById('studyDossierList');
            const text = document.getElementById('recommendedDossierText');
            if (!list || !text) return;

            const next = Array.from(list.querySelectorAll(':scope > .dossier-item'))
                .map(function(row, order) {
                    return {
                        row: row,
                        order: order,
                        stars: row.querySelector('.stars')?.textContent.match(/★/g)?.length || 0
                    };
                })
                .filter(function(item) {
                    return item.row.querySelector('[data-study-status]')?.value !== 'mastered';
                })
                .sort(function(a, b) {
                    return a.stars - b.stars || a.order - b.order;
                });
            const nextItem = next[0];
            if (!nextItem) {
                text.textContent = 'Parcours conseillé terminé : tous les dossiers sont marqués « Fait ».';
                return;
            }

            const name = nextItem.row.querySelector('label > span')?.textContent.trim() || 'Dossier';
            const stars = nextItem.stars;
            text.textContent = 'Prochain dossier conseillé : ' + name + ' — ' +
                stars + (stars === 1 ? ' étoile.' : ' étoiles.');
        }

        function addTrackingField(container, labelText, control, resourceName) {
            const label = document.createElement('label');
            const caption = document.createElement('span');
            label.className = 'dossier-tracking-field';
            if (control.id) label.htmlFor = control.id;
            caption.textContent = labelText;
            control.setAttribute('aria-label', labelText + ' — ' + resourceName);
            label.append(caption, control);
            container.appendChild(label);
        }

        function ensureStudyControls(box, group) {
            const row = box.closest('.dossier-item');
            if (!row) return null;
            const id = box.getAttribute(group.attr);
            const statusKey = studyStorageKey(group.kind, id, 'status');
            let status = readStudyValue(statusKey);
            if (!group.statuses.some(function(option) { return option[0] === status; })) {
                const wasStarted = status ? status !== 'todo' : readStudyValue(group.legacyPrefix + id) === 'true';
                status = wasStarted ? group.checkedStatus : 'todo';
                saveStudyValue(statusKey, status);
            }

            const resourceName = row.querySelector('label')?.textContent.trim() || group.kind + ' ' + id;
            row.classList.add('study-tracked-item');
            row.classList.remove('study-status-todo', 'study-status-in-progress', 'study-status-review', 'study-status-mastered');
            row.classList.add('study-status-' + status);
            row.classList.toggle('completed', status === 'mastered');
            box.checked = status !== 'todo';
            box.hidden = true;
            if (box.parentElement !== row) row.appendChild(box);

            let controls = row.querySelector('.dossier-tracking-controls');
            if (!controls) {
                controls = document.createElement('div');
                controls.className = 'dossier-tracking-controls adm-ui';

                const statusSelect = document.createElement('select');
                statusSelect.id = 'study-status-' + group.kind + '-' + id;
                statusSelect.dataset.studyStatus = '';
                group.statuses.forEach(function(option) {
                    const element = document.createElement('option');
                    element.value = option[0];
                    element.textContent = option[1];
                    statusSelect.appendChild(element);
                });
                addTrackingField(controls, 'État', statusSelect, resourceName);

                row.appendChild(controls);
            }

            const statusSelect = controls.querySelector('[data-study-status]');
            if (statusSelect) statusSelect.value = status;
            return { status: status, id: id, group: group };
        }

        function refreshProgress() {
            const allItems = [];
            studyGroups.forEach(function(group) {
                const boxes = document.querySelectorAll('.dossier-item input[' + group.attr + ']');
                let started = 0;
                let completed = 0;
                boxes.forEach(function(box) {
                    const item = ensureStudyControls(box, group);
                    if (!item) return;
                    if (group.kind === 'dossier') allItems.push(item);
                    if (item.status !== 'todo') started++;
                    if (item.status === 'mastered') completed++;
                });
                const pct = group.kind === 'dossier'
                    ? calculateDossierProgress(completed, boxes.length)
                    : (Math.round((started / boxes.length) * 100) || 0);
                const bar = document.getElementById(group.bar);
                const txt = document.getElementById(group.text);
                if (bar) bar.style.width = pct + '%';
                if (txt) {
                    txt.innerText = group.kind === 'dossier'
                        ? group.label + pct + '% — ' + completed + ' / ' + boxes.length +
                            ' dossiers faits (objectif : ' + Math.ceil(boxes.length / 2) + ')'
                        : group.label + pct + '%';
                }
            });
            updateCorrectionAccess();
            updateCorrectionDossierOptions();
            const consultes = allItems.filter(function(item) { return item.status !== 'todo'; }).length;
            const faits = allItems.filter(function(item) { return item.status === 'mastered'; }).length;
            const aFaire = allItems.length - faits;
            const progress = document.getElementById('overallProgress');
            const progressText = document.getElementById('overallProgressText');
            if (progress) {
                progress.max = allItems.length || 1;
                progress.value = consultes;
            }
            if (progressText) {
                progressText.textContent = consultes + ' / ' + allItems.length + ' commencés · ' +
                    faits + ' fait · ' + aFaire + ' à faire';
            }
            updateRecommendedDossier();
            filterDossiersByDifficulty();
            updateModuleLockUI();
            document.dispatchEvent(new CustomEvent('doctrine:dossiers-updated'));
            updateResumeModule(getLastModule());
        }
        window.bm4RefreshProgress = refreshProgress;
        ['doctrine:login', 'doctrine:logout'].forEach(function(name) {
            document.addEventListener(name, refreshProgress);
        });

        document.addEventListener('change', function(e) {
            if (e.target && e.target.id === 'dossierDifficultyFilter') filterDossiersByDifficulty();
        });
        filterDossiersByDifficulty();
        document.addEventListener('change', function(e) {
            const target = e.target;
            if (!target.matches) return;
            const row = target.closest('.dossier-item');
            if (!row) return;
            const box = row.querySelector('input[data-dossier], input[data-corrige]');
            if (!box) return;
            const group = studyGroups.find(function(candidate) { return box.hasAttribute(candidate.attr); });
            if (!group) return;
            const id = box.getAttribute(group.attr);

            if (target.matches('[data-study-status]')) {
                const status = group.statuses.some(function(option) { return option[0] === target.value; }) ? target.value : 'todo';
                saveStudyValue(studyStorageKey(group.kind, id, 'status'), status);
                box.checked = status !== 'todo';
                saveStudyValue(group.legacyPrefix + id, String(box.checked));
                if (group.kind === 'dossier' && status === 'mastered') enregistrerDossierTermine(id);
                refreshProgress();
            } else if (target === box) {
                const status = box.checked ? group.checkedStatus : 'todo';
                saveStudyValue(studyStorageKey(group.kind, id, 'status'), status);
                saveStudyValue(group.legacyPrefix + id, String(box.checked));
                if (group.kind === 'dossier' && status === 'mastered') enregistrerDossierTermine(id);
                refreshProgress();
            }
        });

        refreshProgress();
        bindInstallPromptHandlers();
        updateNetworkStatus();
        window.addEventListener('offline', function() {
            updateNetworkStatus(false);
        });
        window.addEventListener('online', function() {
            updateNetworkStatus(true);
        });
        registerAppServiceWorker();

        // OG Module initialization
        initializeOGModule();
    });

    function initializeOGModule() {
        // Le menu « OG : Cours & Corrections » est volontairement masqué.
        // Les Officiers Guides accèdent à leurs ressources depuis leur espace dédié.
        const ogButton = document.getElementById('btn-mod-og');
        if (ogButton) ogButton.hidden = true;

        // Setup tab switching
        const tabButtons = document.querySelectorAll('.og-tab-button');
        const tabContents = document.querySelectorAll('.og-tab-content');

        tabButtons.forEach(function(button) {
            button.addEventListener('click', function() {
                const tabName = this.getAttribute('data-tab');

                // Remove active class from all buttons and contents
                tabButtons.forEach(function(btn) {
                    btn.classList.remove('og-tab-active');
                });
                tabContents.forEach(function(content) {
                    content.classList.remove('og-tab-active');
                });

                // Add active class to clicked button and corresponding content
                this.classList.add('og-tab-active');
                const activeContent = document.getElementById(tabName);
                if (activeContent) {
                    activeContent.classList.add('og-tab-active');
                }
            });
        });
    }
