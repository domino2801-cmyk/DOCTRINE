(function () {
    'use strict';
    var containers = Array.from(document.querySelectorAll('[data-ods-exercise-folders]'));
    function auth() { return window.DoctrineAuth; }
    function api(path, options) {
        options = options || {};
        return auth().jeton().then(function (token) {
            if (!token) throw new Error('Session expirée. Reconnectez-vous.');
            var headers = { apikey: auth().key, Authorization: 'Bearer ' + token };
            if (options.body) { headers['Content-Type'] = 'application/json'; headers.Prefer = 'return=representation'; }
            return fetch(auth().url.replace(/\/$/, '') + '/rest/v1/' + path, {
                method: options.method || 'GET', headers: headers,
                body: options.body ? JSON.stringify(options.body) : undefined
            });
        }).then(function (response) {
            if (!response.ok) return response.json().catch(function () { return {}; }).then(function (p) {
                throw new Error(p.message || p.details || 'Erreur Supabase (HTTP ' + response.status + ').');
            });
            return response.status === 204 ? [] : response.json();
        });
    }
    function isAdministrator() {
        return api('rpc/doctrine_is_admin', { method: 'POST', body: {} })
            .then(function (allowed) { return allowed === true; })
            .catch(function () {
                return !!(auth() && typeof auth().estAdmin === 'function' && auth().estAdmin());
            });
    }
    function message(container, value, error) {
        var p = document.createElement('p'); p.className = 'ods-resource-status' + (error ? ' ods-resource-error' : '');
        p.setAttribute('role', 'status'); p.textContent = value; container.replaceChildren(p);
    }
    var officialOdsTitles = {
        1: 'Drones',
        2: 'Économie de guerre',
        3: 'Information',
        4: 'Espace',
        5: 'Climat',
        6: 'Grands fonds',
        7: 'Intelligence artificielle',
        8: 'Ressources humaines et réserve',
        9: 'Indo-Pacifique',
        10: 'Défense européenne'
    };
    function exerciseLabel(row) {
        var number = Number(row.folder_number);
        var title = officialOdsTitles[number] || String(row.title || '').replace(/^Exercice\\s+\\d+\\s*[-—:]?\\s*/i, '').replace(/^\\d{2}[_ -]+/, '').replace(/\\.pdf$/i, '').replace(/_/g, ' ');
        return Number.isInteger(number) && number > 0
            ? 'ODS ' + String(number).padStart(2, '0') + ' — ' + title
            : title;
    }
    function render(container, rows, canAdd) {
        container.replaceChildren();
        var section = document.createElement('section'); section.className = 'ods-resource-group ods-exercise-folder-group';
        var accordion = document.createElement('details');
        accordion.className = 'ods-exercise-folders-accordion';
        accordion.open = false;
        var heading = document.createElement('summary');
        heading.textContent = 'Dossier pour exercice de synthèse';
        accordion.appendChild(heading);
        var list = document.createElement('ul');
        rows.forEach(function (row) {
            var item = document.createElement('li'), button = document.createElement('button');
            button.type = 'button'; button.className = 'ods-resource-button';
            var label = exerciseLabel(row);
            button.textContent = label;
            button.addEventListener('click', function () {
                var viewer = window.DoctrineViewer;
                var url = row.source_kind === 'file' ? 'https://drive.google.com/file/d/' + row.drive_folder_id + '/view' : 'https://drive.google.com/drive/folders/' + row.drive_folder_id;
                if (!viewer || typeof viewer.openDrive !== 'function' || !viewer.openDrive(url, label, '3')) {
                    message(container, 'Visionneuse sécurisée indisponible. Actualisez la page.', true);
                }
            });
            item.appendChild(button); list.appendChild(item);
        });
        if (!rows.length) { var empty = document.createElement('li'); empty.textContent = 'Aucun dossier publié.'; list.appendChild(empty); }
        accordion.appendChild(list); section.appendChild(accordion);
        var questionAccordion = document.createElement('details');
        questionAccordion.className = 'ods-question-open-folders-accordion';
        questionAccordion.open = false;
        var questionHeading = document.createElement('summary');
        questionHeading.textContent = 'Dossier pour exercice Questions ouvertes';
        questionAccordion.appendChild(questionHeading);
        var questionList = document.createElement('ul');
        var questionFolders = [{"id":"1pSltMHPx2X8dtVqiEhEq-Hc0ESp7Gtks","label":"Questions ouvertes — Dossier 01"},{"id":"1LFDdpKE9ei3TYrto-iBavRy67NdLMoCx","label":"Questions ouvertes — Dossier 02"},{"id":"17S1RBFZRGPcDHIhq4HNjqYHNb4rzHxIC","label":"Questions ouvertes — Dossier 03"},{"id":"1CIrp2NbTfnlaFOeCsBPBayMwjI7G6Rsl","label":"Questions ouvertes — Dossier 04"},{"id":"1V42ZCQu3fkR2ta4T6mF1f1vGpJbazEHR","label":"Questions ouvertes — Dossier 05"},{"id":"1hEvIKFoCUKd_zMEuc4_5cHimon8MhNL8","label":"Questions ouvertes — Dossier 06"},{"id":"1rTpja6AESgFBt65HgB0OGvLeK5ShtWUp","label":"Questions ouvertes — Dossier 07"},{"id":"1kTAigAzUtp95uUlVlPsxJwx27f7DkkxC","label":"Questions ouvertes — Dossier 08"},{"id":"1DlpgQcoaYpmjVLpeUlx1wjLkh9jJwMl_","label":"Questions ouvertes — Dossier 09"},{"id":"1cmclIWyLEDmVfByGClqjZO4wiXLetFQs","label":"Questions ouvertes — Dossier 10"}];
        questionFolders.forEach(function (folder) {
            var item = document.createElement('li'), button = document.createElement('button');
            button.type = 'button'; button.className = 'ods-resource-button';
            button.textContent = folder.label;
            button.addEventListener('click', function () {
                var viewer = window.DoctrineViewer;
                var url = 'https://drive.google.com/file/d/' + folder.id + '/view?usp=drive_link';
                if (!viewer || typeof viewer.openDrive !== 'function' || !viewer.openDrive(url, folder.label, '3')) {
                    message(container, 'Visionneuse sécurisée indisponible. Actualisez la page.', true);
                }
            });
            item.appendChild(button); questionList.appendChild(item);
        });
        questionAccordion.appendChild(questionList);
        section.appendChild(questionAccordion);
        container.appendChild(section);
        if (!canAdd) return;
        var form = document.createElement('form'); form.className = 'ods-exercise-folder-add';
        function field(labelText, type, placeholder, max) {
            var label = document.createElement('label'); label.textContent = labelText;
            var input = document.createElement('input'); input.type = type; input.required = type !== 'text' || labelText.indexOf('facultative') === -1;
            input.placeholder = placeholder; if (max) input.maxLength = max; label.appendChild(input); form.appendChild(label); return input;
        }
        var title = field('Nom du nouveau dossier', 'text', 'Intitulé du dossier', 180);
        var link = field('Lien du fichier PDF Google Drive', 'url', 'https://drive.google.com/file/d/…/view', 1000);
        var description = field('Description facultative', 'text', 'Description', 1000); description.required = false;
        var submit = document.createElement('button'); submit.type = 'submit'; submit.textContent = 'Ajouter ce dossier';
        var status = document.createElement('p'); status.className = 'ods-resource-status'; status.setAttribute('role', 'status');
        form.append(submit, status);
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            var match = link.value.trim().match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]{10,80})(?:[/?#]|$)/i);
            if (!match) { status.textContent = 'Lien invalide : utilisez un lien Google Drive de type /file/d/…/view.'; return; }
            submit.disabled = true; status.textContent = 'Ajout en cours…';
            api('ods_exercise_folders', { method: 'POST', body: {
                title: title.value.trim(), description: description.value.trim(),
                drive_folder_id: match[1], source_kind: 'file', is_published: true
            }}).then(function () {
                return api('ods_exercise_folders?select=id,folder_number,title,description,drive_folder_id,source_kind,is_published,created_at&is_published=eq.true&source_kind=eq.file&order=folder_number.asc.nullslast,created_at.asc');
            }).then(function (updated) { render(container, updated, true); })
              .catch(function (error) { status.textContent = error.message || 'Ajout impossible.'; })
              .finally(function () { submit.disabled = false; });
        });
        container.appendChild(form);
    }
    function load() {
        var profile = window.ANC_PROFILE;
        if (!profile || profile.concours !== 'ODS') { containers.forEach(function (c) { c.replaceChildren(); }); return; }
        Promise.all([
            api('ods_exercise_folders?select=id,folder_number,title,description,drive_folder_id,source_kind,is_published,created_at&is_published=eq.true&source_kind=eq.file&order=folder_number.asc.nullslast,created_at.asc'),
            isAdministrator()
        ]).then(function (result) {
            containers.forEach(function (container) { render(container, result[0], result[1]); });
        }).catch(function (error) {
            containers.forEach(function (container) { message(container, error.message || 'Chargement des dossiers impossible.', true); });
        });
    }
    document.addEventListener('doctrine:concours', load);
    document.addEventListener('doctrine:logout', function () { containers.forEach(function (c) { c.replaceChildren(); }); });
    if (window.ANC_PROFILE) load();
})();