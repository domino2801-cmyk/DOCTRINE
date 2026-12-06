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
    function isGuideOG() {
        return auth().jeton().then(function (token) {
            if (!token) return false;
            var claims;
            try {
                var part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
                claims = JSON.parse(decodeURIComponent(escape(atob(part))));
            } catch (_) { return false; }
            var role = String((claims.app_metadata || {}).role || '').trim().toLowerCase();
            if (role !== 'guide' && role !== 'officier_guide') return false;
            return api('profiles?id=eq.' + encodeURIComponent(claims.sub) + '&select=speciality')
                .then(function (rows) {
                    return Array.isArray(rows) && rows.some(function (p) {
                        return String(p.speciality || '').trim().toUpperCase() === 'OG';
                    });
                }).catch(function () { return false; });
        }).catch(function () { return false; });
    }
    function message(container, value, error) {
        var p = document.createElement('p'); p.className = 'ods-resource-status' + (error ? ' ods-resource-error' : '');
        p.setAttribute('role', 'status'); p.textContent = value; container.replaceChildren(p);
    }
    function render(container, rows, canAdd) {
        container.replaceChildren();
        var section = document.createElement('section'); section.className = 'ods-resource-group ods-exercise-folder-group';
        var heading = document.createElement('h4'); heading.textContent = 'Dossiers documentaires — référentiel commun 1 à 16';
        section.appendChild(heading);
        var list = document.createElement('ul');
        rows.forEach(function (row) {
            var item = document.createElement('li'), button = document.createElement('button');
            button.type = 'button'; button.className = 'ods-resource-button';
            button.textContent = (row.folder_number ? 'Dossier ' + row.folder_number + ' : ' : 'Dossier complémentaire : ') + row.title;
            button.addEventListener('click', function () {
                var viewer = window.DoctrineViewer;
                var url = 'https://drive.google.com/drive/folders/' + row.drive_folder_id;
                if (!viewer || typeof viewer.openDrive !== 'function' || !viewer.openDrive(url, row.title, '3')) {
                    message(container, 'Visionneuse sécurisée indisponible. Actualisez la page.', true);
                }
            });
            item.appendChild(button); list.appendChild(item);
        });
        if (!rows.length) { var empty = document.createElement('li'); empty.textContent = 'Aucun dossier publié.'; list.appendChild(empty); }
        section.appendChild(list); container.appendChild(section);
        if (!canAdd) return;
        var form = document.createElement('form'); form.className = 'ods-exercise-folder-add';
        function field(labelText, type, placeholder, max) {
            var label = document.createElement('label'); label.textContent = labelText;
            var input = document.createElement('input'); input.type = type; input.required = type !== 'text' || labelText.indexOf('facultative') === -1;
            input.placeholder = placeholder; if (max) input.maxLength = max; label.appendChild(input); form.appendChild(label); return input;
        }
        var title = field('Nom du nouveau dossier', 'text', 'Intitulé du dossier', 180);
        var link = field('Lien du dossier Google Drive', 'url', 'https://drive.google.com/drive/folders/…', 1000);
        var description = field('Description facultative', 'text', 'Description', 1000); description.required = false;
        var submit = document.createElement('button'); submit.type = 'submit'; submit.textContent = 'Ajouter ce dossier';
        var status = document.createElement('p'); status.className = 'ods-resource-status'; status.setAttribute('role', 'status');
        form.append(submit, status);
        form.addEventListener('submit', function (event) {
            event.preventDefault();
            var match = link.value.trim().match(/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,80})(?:[/?#]|$)/i);
            if (!match) { status.textContent = 'Lien invalide : utilisez un lien Google Drive de type /drive/folders/…'; return; }
            submit.disabled = true; status.textContent = 'Ajout en cours…';
            api('ods_exercise_folders', { method: 'POST', body: {
                title: title.value.trim(), description: description.value.trim(),
                drive_folder_id: match[1], is_published: true
            }}).then(function () {
                return api('ods_exercise_folders?select=id,folder_number,title,description,drive_folder_id,is_published,created_at&is_published=eq.true&order=folder_number.asc.nullslast,created_at.asc');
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
            api('ods_exercise_folders?select=id,folder_number,title,description,drive_folder_id,is_published,created_at&is_published=eq.true&order=folder_number.asc.nullslast,created_at.asc'),
            isGuideOG()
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