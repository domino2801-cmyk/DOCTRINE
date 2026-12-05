(function () {
    'use strict';

    var requestId = 0;
    var containers = Array.from(document.querySelectorAll('[data-ods-resources]'));
    var module1ExcludedDriveIds = [
        '1utq1-TQPjo7u06JCXSUwkCOx0BUKJGwF',
        '1bBU1tVmsDlqOytDa5cntRUmcvP1mQ2mv'
    ];
    var module1ReplacedDriveIds = [
        '1KF34njOOsDFRuc0KBaFRVQzLGOTQMDdL',
        '1-cT8tjGjdFZa6EWRsKCu7zjc5obMdQqZ',
        '1y7sNBP-E6tmiXxUMcQgfM7IAPrDMfTK2',
        '1wZVzCIhbZwHpjEoaibBkd_VenEKslA1X',
        '1784I6_EHxONpKuYseoR5eHOiV1IIonNz'
    ];
    var module5ExcludedDriveIds = [
        '18itzZiNOP8-fPvk_ThFAwk6b1Dj5lwLc',
        '1MVTOHVF2wUHUMttuqnL1xd2P17bRXo_R',
        '1Ed4yxZXyGLIGIKrp_SmECdfNYOCByx0Z',
        '1yOdtEbyWUpTiL6Yl8n4Oet-QIBlVTNpg'
    ];
    var module6ExcludedDriveIds = [
        '1w_kogvkRaaZ2diQuM3Yoghpi8HZDxjKi'
    ];
    var module1Replacement = {
        module_num: 1,
        dossier_drive: '01 - Présentation ODS',
        titre: 'Présentation du concours ODS',
        format_fichier: '',
        drive_id: '1-Tk4g_heE2m8Cm_AEIa8ju3CaDnj_zLB',
        preview_url: 'https://drive.google.com/file/d/1-Tk4g_heE2m8Cm_AEIa8ju3CaDnj_zLB/view'
    };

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

    function displayTitle(resource, moduleNum) {
        var isJuryReport = moduleNum === 1 &&
            resource.dossier_drive === '06 - Rapport jury' &&
            resource.titre.indexOf('Rapport du jury ODS ') === 0;
        if (isJuryReport || !resource.format_fichier) return resource.titre;
        return resource.titre + ' (' + resource.format_fichier + ')';
    }

    function juryReportYear(resource) {
        var match = /^Rapport du jury ODS (\d{4})$/.exec(resource.titre);
        return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
    }

    function render(container, resources) {
        var moduleNum = Number(container.dataset.odsResources);
        var moduleRows = resources.filter(function (resource) {
            return Number(resource.module_num) === moduleNum &&
                (!container.dataset.odsFolder || resource.dossier_drive === container.dataset.odsFolder) &&
                !(moduleNum === 1 && (
                    module1ExcludedDriveIds.indexOf(resource.drive_id) !== -1 ||
                    module1ReplacedDriveIds.indexOf(resource.drive_id) !== -1
                )) &&
                !(moduleNum === 5 && module5ExcludedDriveIds.indexOf(resource.drive_id) !== -1) &&
                !(moduleNum === 6 && module6ExcludedDriveIds.indexOf(resource.drive_id) !== -1);
        });
        var isJuryReports = moduleNum === 1 && container.dataset.odsFolder === '06 - Rapport jury';
        if (isJuryReports) {
            moduleRows.sort(function (a, b) { return juryReportYear(a) - juryReportYear(b); });
        }
        if (moduleNum === 1 && container.dataset.odsFolder === module1Replacement.dossier_drive &&
            !moduleRows.some(function (resource) { return resource.drive_id === module1Replacement.drive_id; })) {
            moduleRows.push(module1Replacement);
        }
        container.replaceChildren();
        if (!moduleRows.length) {
            showMessage(container, 'Aucune ressource ODS publiée dans ce module.', false);
            return;
        }

        var groups = new Map();
        moduleRows.forEach(function (resource) {
            if (!groups.has(resource.dossier_drive)) groups.set(resource.dossier_drive, []);
            groups.get(resource.dossier_drive).push(resource);
        });
        groups.forEach(function (items, folder) {
            var section = document.createElement('section');
            section.className = isJuryReports ? 'ods-resource-group ods-jury-reports' : 'ods-resource-group';
            if (container.dataset.odsHideFolderTitle !== 'true') {
                var heading = document.createElement('h4');
                heading.textContent = container.dataset.odsFolderTitle || folder;
                section.appendChild(heading);
            }
            var list = document.createElement('ul');
            items.forEach(function (resource) {
                var item = document.createElement('li');
                var button = document.createElement('button');
                button.type = 'button';
                button.className = 'ods-resource-button';
                button.textContent = displayTitle(resource, moduleNum);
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
        if (moduleNum !== 1 && !container.dataset.odsFolder) {
            var help = document.createElement('p');
            help.className = 'ods-resource-status';
            help.textContent = 'Les documents s’ouvrent dans la visionneuse sécurisée ; le téléchargement est proposé depuis celle-ci.';
            container.appendChild(help);
        }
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
        var query = 'ressources_drive?select=module_num,dossier_drive,titre,format_fichier,drive_id,preview_url,role_requis,ordre_affichage' +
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
