(function () {
    'use strict';

    var requestId = 0;
    var containers = Array.from(document.querySelectorAll('[data-ods-resources]'));

    function showMessage(container, text, isError) {
        container.replaceChildren();
        var message = document.createElement('p');
        message.className = isError ? 'ods-resource-status ods-resource-error' : 'ods-resource-status';
        message.setAttribute('role', 'status');
        message.textContent = text;
        container.appendChild(message);
    }

    function api(path) {
        var auth = window.DoctrineAuth;
        return auth.jeton().then(function (token) {
            if (!token) throw new Error('Session expirée. Reconnectez-vous puis réessayez.');
            return fetch(auth.url.replace(/\/$/, '') + '/rest/v1/' + path, {
                headers: { apikey: auth.key, Authorization: 'Bearer ' + token }
            });
        }).then(function (response) {
            if (!response.ok) throw new Error('Chargement des ressources ODS refusé (HTTP ' + response.status + ').');
            return response.json();
        });
    }

    function render(container, resources) {
        var moduleNum = Number(container.dataset.odsResources);
        var moduleRows = resources.filter(function (resource) {
            return Number(resource.module_num) === moduleNum &&
                (!container.dataset.odsFolder || resource.dossier_drive === container.dataset.odsFolder);
        });
        container.replaceChildren();
        if (!moduleRows.length) {
            showMessage(container, 'Aucune ressource ODS publiée dans ce module.', false);
            return;
        }

        if (moduleNum === 2) {
            var methodologyList = document.createElement('ul');
            methodologyList.style.listStyle = 'none';
            methodologyList.style.paddingLeft = '0';
            moduleRows.forEach(function (resource) {
                var item = document.createElement('li');
                item.style.marginBottom = '10px';
                var row = document.createElement('div');
                row.className = 'dossier-item';
                row.style.display = 'flex';
                row.style.justifyContent = 'space-between';
                row.style.alignItems = 'center';
                var title = document.createElement('span');
                title.className = 'dossier-text';
                title.textContent = resource.titre;
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'doc-link';
                button.textContent = 'Ouvrir';
                button.addEventListener('click', function () {
                    var viewer = window.DoctrineViewer;
                    if (!viewer || typeof viewer.openDrive !== 'function' ||
                        !viewer.openDrive(resource.preview_url, resource.titre, String(moduleNum))) {
                        showMessage(container, 'La visionneuse sécurisée est indisponible. Actualisez la page puis réessayez.', true);
                    }
                });
                row.appendChild(title);
                row.appendChild(button);
                item.appendChild(row);
                methodologyList.appendChild(item);
            });
            container.appendChild(methodologyList);
            return;
        }

        var groups = new Map();
        moduleRows.forEach(function (resource) {
            if (!groups.has(resource.dossier_drive)) groups.set(resource.dossier_drive, []);
            groups.get(resource.dossier_drive).push(resource);
        });
        groups.forEach(function (items, folder) {
            var section = document.createElement('section');
            section.className = 'ods-resource-group';
            var heading = document.createElement('h4');
            heading.textContent = container.dataset.odsFolderTitle || folder;
            section.appendChild(heading);
            var list = document.createElement('ul');
            items.forEach(function (resource) {
                var item = document.createElement('li');
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'ods-resource-button';
                button.textContent = resource.titre + ' (' + resource.format_fichier + ')';
                button.addEventListener('click', function () {
                    var viewer = window.DoctrineViewer;
                    if (!viewer || typeof viewer.openDrive !== 'function' ||
                        !viewer.openDrive(resource.preview_url, resource.titre, String(moduleNum))) {
                        showMessage(container, 'La visionneuse sécurisée est indisponible. Actualisez la page puis réessayez.', true);
                    }
                });
                item.appendChild(button);
                list.appendChild(item);
            });
            section.appendChild(list);
            container.appendChild(section);
        });
        var help = document.createElement('p');
        help.className = 'ods-resource-status';
        help.textContent = 'Les documents s’ouvrent dans la visionneuse sécurisée ; le téléchargement est proposé depuis celle-ci.';
        container.appendChild(help);
    }

    function load(profile) {
        var profileSummary = document.getElementById('ods-module1-profile');
        if (profileSummary) {
            profileSummary.textContent = profile && profile.concours === 'ODS'
                ? 'Votre parcours : ' + (profile.voie || 'voie à confirmer') + ' — ' +
                    (profile.specialite || 'spécialité à confirmer') + '.'
                : '';
        }
        var current = ++requestId;
        if (!profile || profile.concours !== 'ODS') {
            containers.forEach(function (container) { container.replaceChildren(); });
            return;
        }
        containers.forEach(function (container) {
            showMessage(container, 'Chargement des ressources ODS…', false);
        });
        var query = 'ressources_drive?select=module_num,dossier_drive,titre,format_fichier,preview_url,role_requis,ordre_affichage' +
            '&concours=eq.ODS&order=module_num.asc,ordre_affichage.asc';
        api(query).then(function (resources) {
            if (current !== requestId) return;
            containers.forEach(function (container) { render(container, resources); });
        }).catch(function (error) {
            if (current !== requestId) return;
            console.error('Chargement des ressources ODS impossible.', error);
            containers.forEach(function (container) {
                showMessage(container, error.message || 'Impossible de charger les ressources ODS.', true);
            });
        });
    }

    document.addEventListener('doctrine:concours', function (event) {
        load(event.detail);
    });
    document.addEventListener('doctrine:logout', function () {
        requestId++;
        containers.forEach(function (container) { container.replaceChildren(); });
    });
    if (window.ANC_PROFILE) load(window.ANC_PROFILE);
})();
