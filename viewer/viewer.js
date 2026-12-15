/*
 * Visionneuse intégrée : les liens Google Drive des modules s'ouvrent dans l'application.
 * Le contenu transite par la fonction Supabase « drive-proxy » (compte de service) : l'adresse
 * Drive n'est jamais ouverte par le candidat. Si la fonction n'est pas déployée, repli sur
 * l'aperçu Drive intégré. Le bouton « Télécharger » enregistre un événement de suivi.
 */
(function () {
    'use strict';

    var panneau;
    var titre;
    var corps;
    var retour;
    var telecharger;
    var toutBtn;
    var dernierFocus;
    var urlObjet = null;
    var courant = null;
    var dossierCourant = null;
    var requete = 0;
    var minuterieTelechargement = null;

    function auth() { return window.DoctrineAuth; }

    function identifier(href) {
        var url;
        try { url = new URL(href); } catch (e) { return null; }
        if (url.protocol !== 'https:') return null;
        if (url.hostname === 'docs.google.com') {
            var g = url.pathname.match(/^\/(?:document|spreadsheets|presentation)\/d\/([\w-]+)/);
            return g ? { type: 'file', id: g[1] } : null;
        }
        if (url.hostname !== 'drive.google.com') return null;
        var f = url.pathname.match(/^\/file\/d\/([\w-]+)/);
        if (f) return { type: 'file', id: f[1] };
        // Les liens de partage Drive utilisent fréquemment /open?id=… ou /uc?id=….
        // Ils doivent passer par le proxy sécurisé comme les liens /file/d/….
        if (url.pathname === '/open' || url.pathname === '/uc') {
            var partage = url.searchParams.get('id');
            if (partage && /^[\w-]{10,80}$/.test(partage)) return { type: 'file', id: partage };
        }
        var d = url.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)/);
        if (d) return { type: 'folder', id: d[1] };
        return null;
    }

    function proxy(action, id) {
        return auth().jeton().then(function (jeton) {
            if (!jeton) throw new Error('Session expirée');
            return fetch(auth().url + '/functions/v1/drive-proxy?action=' + action + '&id=' + encodeURIComponent(id), {
                headers: { apikey: auth().key, Authorization: 'Bearer ' + jeton }
            });
        });
    }

    function element(tag, classe, texte) {
        var n = document.createElement(tag);
        if (classe) n.className = classe;
        if (texte) n.textContent = texte;
        return n;
    }

    function bouton(classe, texte, action) {
        var b = element('button', classe, texte);
        b.type = 'button';
        b.addEventListener('click', action);
        return b;
    }

    function construire() {
        if (panneau) return;
        panneau = element('dialog');
        panneau.id = 'doc-viewer';
        // Le dialogue natif rejoint la couche supérieure du navigateur.

        panneau.setAttribute('aria-label', 'Visionneuse de document');

        var barre = element('div', 'dv-bar');
        retour = bouton('dv-btn', '← Dossier', function () { if (dossierCourant) afficherDossier(dossierCourant); });
        retour.hidden = true;
        titre = element('span', 'dv-title');
        telecharger = bouton('dv-btn dv-download', '⬇ Télécharger', telechargerCourant);
        telecharger.hidden = true;
        toutBtn = bouton('dv-btn dv-download', '⬇ Tout télécharger', telechargerTout);
        toutBtn.hidden = true;
        barre.append(retour, titre, toutBtn, telecharger, bouton('dv-btn', 'Fermer', fermer));

        corps = element('div', 'dv-body');
        panneau.append(barre, corps);
        document.body.appendChild(panneau);
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && panneau.open) fermer();
        });
    }

    function libererObjet() {
        if (urlObjet) { URL.revokeObjectURL(urlObjet); urlObjet = null; }
        courant = null;
        telecharger.hidden = true;
        toutBtn.hidden = true;
    }

    function message(texte, erreur) {
        corps.replaceChildren(element('p', 'dv-msg' + (erreur ? ' dv-err' : ''), texte));
    }

    function messageErreur(r) {
        if (r.status === 401) return 'Session expirée : reconnectez-vous.';
        if (r.status === 404) return 'Document introuvable ou non partagé avec l\u2019application.';
        if (r.status === 403) return 'Accès réservé : transmettez d’abord la note de synthèse associée à ce sujet. Si elle a déjà été transmise, contactez votre Officier Guide.';
        return 'Impossible d\u2019ouvrir ce document pour le moment.';
    }

    function afficherFichier(id, nom, contexte) {
        var numero = ++requete;
        libererObjet();
        titre.textContent = nom;
        retour.hidden = !dossierCourant;
        message('Chargement du document…');
        return proxy('file', id).then(function (r) {
            if (numero !== requete) return;
            if (!r.headers.get('X-Doctrine-Proxy')) return message('La visionneuse sécurisée est indisponible. Le document ne sera pas ouvert sur Google Drive.', true);
            if (!r.ok) return message(messageErreur(r), true);
            var fichier = r.headers.get('X-File-Name');
            var type = (r.headers.get('Content-Type') || '').split(';')[0];
            return r.blob().then(function (blob) {
                if (numero !== requete) return;
                var nomFichier = fichier ? decodeURIComponent(fichier) : nom;
                titre.textContent = nomFichier;
                // Drive peut servir un .html en text/plain : on force le type pour l'afficher en page et non en code source.
                if (/\.html?$/i.test(nomFichier)) {
                    type = 'text/html';
                    blob = new Blob([blob], { type: 'text/html;charset=utf-8' });
                }
                urlObjet = URL.createObjectURL(blob);
                courant = { nom: nomFichier, url: contexte && contexte.url || '', module: contexte && contexte.module || '' };
                telecharger.hidden = false;
                montrer(type, urlObjet, id);
            });
        }).catch(function () {
            if (numero === requete) message('Impossible de charger le document dans la visionneuse sécurisée. Réessayez plus tard.', true);
        });
    }

    var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
    var PDFJS_SRI = 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e';
    var chargementPdfjs = null;

    function tactile() {
        return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    }

    function chargerPdfjs() {
        if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
        if (!chargementPdfjs) {
            chargementPdfjs = new Promise(function (resolve, reject) {
                var s = document.createElement('script');
                s.src = PDFJS + 'pdf.min.js';
                s.integrity = PDFJS_SRI;
                s.crossOrigin = 'anonymous';
                s.onload = function () {
                    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
                    resolve(window.pdfjsLib);
                };
                s.onerror = function () { chargementPdfjs = null; reject(new Error('pdfjs')); };
                document.head.appendChild(s);
            });
        }
        return chargementPdfjs;
    }

    window.DoctrinePdfLoader = chargerPdfjs;

    // Safari/Chrome mobiles n'affichent pas un PDF dans une iframe : rendu page par page.
    function montrerPdfMobile(src) {
        var numero = requete;
        message('Chargement du document…');
        chargerPdfjs().then(function (pdfjs) {
            return pdfjs.getDocument(src).promise;
        }).then(function (pdf) {
            if (numero !== requete) return pdf.destroy();
            var pages = element('div', 'dv-pages');
            corps.replaceChildren(pages);
            var largeur = Math.max(corps.clientWidth - 16, 200);
            var ratio = Math.min(window.devicePixelRatio || 1, 2);
            var suite = Promise.resolve();
            for (var i = 1; i <= pdf.numPages; i++) {
                suite = suite.then(function (n) {
                    return function () {
                        if (numero !== requete) return;
                        return pdf.getPage(n).then(function (page) {
                            var base = page.getViewport({ scale: 1 });
                            var vue = page.getViewport({ scale: (largeur / base.width) * ratio });
                            var canvas = element('canvas', 'dv-page');
                            canvas.width = Math.floor(vue.width);
                            canvas.height = Math.floor(vue.height);
                            canvas.style.width = largeur + 'px';
                            pages.appendChild(canvas);
                            return page.render({ canvasContext: canvas.getContext('2d'), viewport: vue }).promise;
                        });
                    };
                }(i));
            }
            return suite;
        }).catch(function () {
            if (numero !== requete) return;
            var lien = element('a', 'dv-btn dv-open-tab', 'Ouvrir le PDF dans un nouvel onglet');
            lien.href = src;
            lien.target = '_blank';
            lien.rel = 'noopener';
            corps.replaceChildren(lien);
        });
    }

    function montrer(type, src, id) {
        var noeud;
        if (type === 'application/pdf') {
            if (tactile()) return montrerPdfMobile(src);
            noeud = element('iframe', 'dv-frame');
            noeud.title = 'Document';
        } else if (type === 'text/html') {
            // Sans allow-same-origin : le HTML s'exécute dans une origine isolée, sans accès à la session.
            noeud = element('iframe', 'dv-frame');
            noeud.title = 'Document';
            noeud.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
        } else if (type.indexOf('image/') === 0) {
            noeud = element('img', 'dv-img');
            noeud.alt = titre.textContent;
        } else if (type.indexOf('video/') === 0) {
            noeud = element('video', 'dv-video');
            noeud.controls = true;
            noeud.setAttribute('controlsList', 'nodownload');
        } else {
            // Formats non lisibles par le navigateur (Excel, Word…) : ne jamais basculer vers l’interface Google Drive.
            return message('Aperçu intégré indisponible pour ce format. Utilisez « Télécharger ».');
        }
        noeud.src = src;
        corps.replaceChildren(noeud);
    }

    // Aucun repli vers Google Drive : l'accès doit rester dans la visionneuse DOCTRINE.

    function afficherDossier(id, nom) {
        var numero = ++requete;
        libererObjet();
        dossierCourant = id;
        retour.hidden = true;
        if (nom) titre.textContent = nom;
        message('Chargement du dossier…');
        proxy('list', id).then(function (r) {
            if (numero !== requete) return;
            if (!r.headers.get('X-Doctrine-Proxy')) return message('Ce dossier nécessite le proxy sécurisé (voir README).', true);
            if (!r.ok) return message(messageErreur(r), true);
            return r.json().then(function (d) {
                if (numero !== requete) return;
                titre.textContent = d.name || 'Dossier';
                dossierNom = d.name || nom || 'dossier';
                var liste = element('ul', 'dv-list');
                (d.files || []).forEach(function (f) {
                    var li = document.createElement('li');
                    var dossier = f.mimeType === 'application/vnd.google-apps.folder';
                    li.appendChild(bouton('dv-item', (dossier ? '📁 ' : '📄 ') + f.name, function () {
                        if (dossier) afficherDossier(f.id, f.name);
                        else afficherFichier(f.id, f.name, { module: contexteModule, url: 'https://drive.google.com/file/d/' + f.id });
                    }));
                    liste.appendChild(li);
                });
                if (!liste.children.length) return message('Dossier vide.');
                corps.replaceChildren(liste);
                toutBtn.hidden = false;
            });
        }).catch(function () {
            if (numero === requete) message('Impossible d\u2019ouvrir ce dossier pour le moment.', true);
        });
    }

    var contexteModule = '';
    var dossierNom = '';
    var toutEnCours = false;
    var tableCrc = null;

    function crc32(octets) {
        if (!tableCrc) {
            tableCrc = new Uint32Array(256);
            for (var n = 0; n < 256; n++) {
                var c = n;
                for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
                tableCrc[n] = c >>> 0;
            }
        }
        var crc = 0xFFFFFFFF;
        for (var i = 0; i < octets.length; i++) crc = tableCrc[(crc ^ octets[i]) & 0xFF] ^ (crc >>> 8);
        return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    // Archive ZIP sans compression (suffisant pour des PDF/Office déjà compressés)
    function creerZip(entrees) {
        var encodeur = new TextEncoder();
        var morceaux = [];
        var centrale = [];
        var decalage = 0;
        var d = new Date();
        var heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
        var date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
        entrees.forEach(function (e) {
            var nom = encodeur.encode(e.nom);
            var crc = crc32(e.donnees);
            var local = new DataView(new ArrayBuffer(30));
            local.setUint32(0, 0x04034b50, true);
            local.setUint16(4, 20, true);
            local.setUint16(6, 0x0800, true);
            local.setUint16(10, heure, true);
            local.setUint16(12, date, true);
            local.setUint32(14, crc, true);
            local.setUint32(18, e.donnees.length, true);
            local.setUint32(22, e.donnees.length, true);
            local.setUint16(26, nom.length, true);
            morceaux.push(local.buffer, nom, e.donnees);
            var cd = new DataView(new ArrayBuffer(46));
            cd.setUint32(0, 0x02014b50, true);
            cd.setUint16(4, 20, true);
            cd.setUint16(6, 20, true);
            cd.setUint16(8, 0x0800, true);
            cd.setUint16(12, heure, true);
            cd.setUint16(14, date, true);
            cd.setUint32(16, crc, true);
            cd.setUint32(20, e.donnees.length, true);
            cd.setUint32(24, e.donnees.length, true);
            cd.setUint16(28, nom.length, true);
            cd.setUint32(42, decalage, true);
            centrale.push(cd.buffer, nom);
            decalage += 30 + nom.length + e.donnees.length;
        });
        var tailleCentrale = centrale.reduce(function (t, m) { return t + (m.byteLength || m.length); }, 0);
        var fin = new DataView(new ArrayBuffer(22));
        fin.setUint32(0, 0x06054b50, true);
        fin.setUint16(8, entrees.length, true);
        fin.setUint16(10, entrees.length, true);
        fin.setUint32(12, tailleCentrale, true);
        fin.setUint32(16, decalage, true);
        return new Blob(morceaux.concat(centrale, [fin.buffer]), { type: 'application/zip' });
    }

    function nomSur(nom) {
        return String(nom || 'document').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'document';
    }

    // Parcourt le dossier (sous-dossiers inclus) et accumule les fichiers téléchargés via le proxy
    function collecter(id, prefixe, entrees, bilan, profondeur) {
        return proxy('list', id).then(function (r) {
            if (!r.ok || !r.headers.get('X-Doctrine-Proxy')) throw new Error('liste');
            return r.json();
        }).then(function (d) {
            return (d.files || []).reduce(function (suite, f) {
                return suite.then(function () {
                    if (f.mimeType === 'application/vnd.google-apps.folder') {
                        return profondeur < 8 ? collecter(f.id, prefixe + nomSur(f.name) + '/', entrees, bilan, profondeur + 1) : null;
                    }
                    bilan.total++;
                    toutBtn.textContent = '⏳ ' + bilan.fait + '/' + bilan.total + '…';
                    return proxy('file', f.id).then(function (rf) {
                        if (!rf.ok) throw new Error('fichier');
                        var entete = rf.headers.get('X-File-Name');
                        return rf.arrayBuffer().then(function (buf) {
                            var base = nomSur(entete ? decodeURIComponent(entete) : f.name);
                            var nom = prefixe + base;
                            var n = 1;
                            while (bilan.noms[nom]) nom = prefixe + (n++) + '_' + base;
                            bilan.noms[nom] = true;
                            entrees.push({ nom: nom, donnees: new Uint8Array(buf) });
                            bilan.fait++;
                        });
                    }).catch(function () { bilan.echecs++; });
                });
            }, Promise.resolve());
        });
    }

    function telechargerTout() {
        if (toutEnCours || !dossierCourant) return;
        toutEnCours = true;
        toutBtn.disabled = true;
        var entrees = [];
        var bilan = { total: 0, fait: 0, echecs: 0, noms: {} };
        var nomDossier = dossierNom || 'dossier';
        collecter(dossierCourant, '', entrees, bilan, 0).then(function () {
            if (!entrees.length) throw new Error('vide');
            if (bilan.echecs) throw new Error('Échec de ' + bilan.echecs + ' fichier(s) : archive complète impossible.');
            var url = URL.createObjectURL(creerZip(entrees));
            var a = document.createElement('a');
            a.href = url;
            a.download = nomSur(nomDossier) + '.zip';
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
            toutBtn.textContent = bilan.echecs ? '✓ Zip prêt (' + bilan.echecs + ' échec)' : '✓ ' + bilan.fait + ' fichiers';
            document.dispatchEvent(new CustomEvent('doctrine:download', {
                detail: { module: contexteModule, title: nomSur(nomDossier) + '.zip', url: 'https://drive.google.com/drive/folders/' + dossierCourant }
            }));
        }).catch(function (error) {
            toutBtn.textContent = bilan.echecs
                ? '⚠ ' + bilan.echecs + ' fichier(s) non téléchargé(s)'
                : '⚠ Échec du téléchargement';
        }).then(function () {
            toutEnCours = false;
            toutBtn.disabled = false;
            setTimeout(function () { toutBtn.textContent = '⬇ Tout télécharger'; }, 3000);
        });
    }

    function telechargerCourant() {
        if (!urlObjet || !courant) {
            message('Le document n’est pas encore prêt au téléchargement. Rechargez-le puis réessayez.', true);
            return;
        }
        var nom = nomSur(courant.nom || 'document');
        // Conserver un lien manuel visible si le navigateur bloque le clic programmatique.
        var lienSecours = corps.querySelector('.dv-download-fallback');
        if (!lienSecours) {
            lienSecours = element('p', 'dv-download-fallback');
            corps.appendChild(lienSecours);
        }
        lienSecours.replaceChildren();
        var aide = element('span', '', 'Si le téléchargement ne démarre pas automatiquement : ');
        var lien = element('a', '', 'cliquer ici pour télécharger ' + nom);
        lien.href = urlObjet;
        lien.download = nom;
        lien.setAttribute('aria-label', 'Télécharger ' + nom);
        lienSecours.append(aide, lien);

        var a = document.createElement('a');
        a.href = urlObjet;
        a.download = nom;
        a.style.position = 'fixed';
        a.style.left = '-10000px';
        a.setAttribute('aria-hidden', 'true');
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (minuterieTelechargement) clearTimeout(minuterieTelechargement);
        telecharger.textContent = '✓ Lien de téléchargement prêt';
        telecharger.classList.remove('dv-download-done');
        void telecharger.offsetWidth;
        telecharger.classList.add('dv-download-done');
        minuterieTelechargement = setTimeout(function () {
            telecharger.classList.remove('dv-download-done');
            telecharger.textContent = '⬇ Télécharger';
            minuterieTelechargement = null;
        }, 2500);
        document.dispatchEvent(new CustomEvent('doctrine:download', {
            detail: { module: courant.module, title: nom, url: courant.url }
        }));
    }

    function ouvrir(cible, libelle, module, urlOrigine) {
        construire();
        dernierFocus = document.activeElement;
        contexteModule = module;
        dossierCourant = null;
        if (!panneau.open) panneau.showModal();
        document.body.classList.add('dv-open');
        panneau.querySelector('.dv-btn:last-child').focus();
        if (cible.type === 'folder') afficherDossier(cible.id, libelle);
        else afficherFichier(cible.id, libelle, { module: module, url: urlOrigine });
    }

    function ouvrirDrive(url, nom, module) {
        var cible = identifier(url);
        if (!cible) return false;
        ouvrir(cible, nom || 'Dossier', module || 'exercices-corrections', url);
        return true;
    }

    function ouvrirDocumentSigne(url, nom, typeAttendu, module) {
        var urlSupabase;
        var urlDocument;
        try {
            urlSupabase = new URL(auth().url);
            urlDocument = new URL(url, urlSupabase);
        } catch (e) {
            return Promise.reject(new Error('URL documentaire invalide.'));
        }
        // Supabase peut fournir le chemin complet ou le chemin relatif au service Storage.
        // L'origine du projet, le bucket autorisé et le jeton restent obligatoires.
        var allowedSignedPath = /^\/(?:storage\/v1\/)?object\/sign\/(?:guide-document-proposals|anc-submissions)\//.test(urlDocument.pathname);
        if (urlDocument.protocol !== 'https:' || urlDocument.origin !== urlSupabase.origin ||
            !allowedSignedPath || !urlDocument.searchParams.has('token')) {
            return Promise.reject(new Error('URL documentaire signée non autorisée.'));
        }

        construire();
        dernierFocus = document.activeElement;
        contexteModule = module || '';
        dossierCourant = null;
        if (!panneau.open) panneau.showModal();
        panneau.setAttribute('tabindex', '-1');
        document.body.classList.add('dv-open');
        panneau.focus({ preventScroll: true });
        panneau.querySelector('.dv-btn:last-child').focus();

        var numero = ++requete;
        libererObjet();
        titre.textContent = nom || 'Document';
        retour.hidden = true;
        message('Chargement du document…');
        return fetch(urlDocument.href).then(function (r) {
            if (!r.ok) throw new Error('Réponse Storage ' + r.status);
            var type = (r.headers.get('Content-Type') || typeAttendu || 'application/octet-stream').split(';')[0];
            return r.blob().then(function (blob) { return { blob: blob, type: type }; });
        }).then(function (resultat) {
            if (numero !== requete) return;
            var nomFichier = nomSur(nom || 'document');
            urlObjet = URL.createObjectURL(new Blob([resultat.blob], { type: resultat.type }));
            courant = {
                nom: nomFichier,
                url: urlSupabase.origin + urlDocument.pathname.slice(0, urlDocument.pathname.lastIndexOf('/') + 1),
                module: module || ''
            };
            titre.textContent = nomFichier;
            telecharger.hidden = false;
            montrer(resultat.type, urlObjet, null);
        }).catch(function () {
            // Le téléchargement par fetch peut être bloqué par CORS sur Storage.
            // Le navigateur peut toutefois afficher directement le PDF distant dans l'iframe,
            // sans lire son contenu depuis JavaScript.
            if (numero !== requete) return;
            var frame = element('iframe', 'dv-frame');
            frame.title = nom || 'Document PDF';
            frame.referrerPolicy = 'no-referrer';
            frame.src = urlDocument.href;
            var secours = element('p', 'dv-download-fallback');
            secours.appendChild(element('span', '', 'Si le PDF ne s’affiche pas dans la fenêtre : '));
            var lien = element('a', '', 'ouvrir ou télécharger le document');
            lien.href = urlDocument.href;
            lien.target = '_blank';
            lien.rel = 'noopener noreferrer';
            secours.appendChild(lien);
            corps.replaceChildren(frame, secours);
            titre.textContent = nom || 'Document PDF';
            telecharger.hidden = true;
            return { fallback: true };
        });
    }


    // ODS : téléchargement serveur authentifié, sans cadrer directement le domaine Storage.
    function ouvrirDepotOds(submissionId, nom, module) {
        construire();
        dernierFocus = document.activeElement;
        contexteModule = module || '';
        dossierCourant = null;
        if (!panneau.open) panneau.showModal();
        panneau.setAttribute('tabindex', '-1');
        document.body.classList.add('dv-open');
        panneau.focus({ preventScroll: true });
        panneau.querySelector('.dv-btn:last-child').focus();
        var numero = ++requete;
        libererObjet();
        titre.textContent = nom || 'Document ODS';
        retour.hidden = true;
        message('Chargement sécurisé du document…');
        return auth().jeton().then(function (jeton) {
            if (!jeton) throw new Error('Session expirée : reconnectez-vous.');
            return fetch(auth().url.replace(/\/$/, '') + '/functions/v1/ods-document-proxy?submission_id=' +
                encodeURIComponent(submissionId), {
                headers: { apikey: auth().key, Authorization: 'Bearer ' + jeton }
            });
        }).then(function (response) {
            if (!response.ok) return response.json().catch(function () { return {}; }).then(function (p) {
                throw new Error(p.error || 'Document ODS inaccessible (HTTP ' + response.status + ').');
            });
            if (response.headers.get('X-Doctrine-Proxy') !== 'ods-document-proxy' ||
                (response.headers.get('Content-Type') || '').split(';')[0] !== 'application/pdf') {
                throw new Error('Réponse documentaire non reconnue.');
            }
            return response.blob();
        }).then(function (blob) {
            if (numero !== requete) return;
            var nomFichier = nomSur(nom || 'document-ods.pdf');
            if (!/\.pdf$/i.test(nomFichier)) nomFichier += '.pdf';
            urlObjet = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
            courant = { nom: nomFichier, url: 'ods-submission:' + submissionId, module: module || '' };
            titre.textContent = nomFichier;
            telecharger.hidden = false;
            montrer('application/pdf', urlObjet, null);
        }).catch(function (error) {
            if (numero === requete) message(error.message || 'Impossible de charger le document ODS.', true);
            throw error;
        });
    }

    function ouvrirPdfSigne(url, nom, module) {
        var urlSupabase;
        var urlDocument;
        try {
            urlSupabase = new URL(auth().url);
            urlDocument = new URL(url, urlSupabase);
        } catch (e) {
            return Promise.reject(new Error('URL PDF invalide.'));
        }
        if (urlDocument.protocol !== 'https:' || urlDocument.origin !== urlSupabase.origin ||
            !urlDocument.pathname.startsWith('/storage/v1/object/sign/candidate-fiches/') ||
            !urlDocument.searchParams.has('token')) {
            return Promise.reject(new Error('URL PDF signée non autorisée.'));
        }

        construire();
        dernierFocus = document.activeElement;
        contexteModule = module || '';
        dossierCourant = null;
        if (!panneau.open) panneau.showModal();
        panneau.setAttribute('tabindex', '-1');
        document.body.classList.add('dv-open');
        panneau.focus({ preventScroll: true });
        panneau.querySelector('.dv-btn:last-child').focus();

        var numero = ++requete;
        libererObjet();
        titre.textContent = nom || 'Document PDF';
        retour.hidden = true;
        message('Chargement du document…');
        return fetch(urlDocument.href).then(function (r) {
            if (!r.ok) throw new Error('Réponse Storage ' + r.status);
            var type = (r.headers.get('Content-Type') || '').split(';')[0];
            if (type !== 'application/pdf') throw new Error('Le fichier reçu n’est pas un PDF.');
            return r.blob();
        }).then(function (blob) {
            if (numero !== requete) return;
            urlObjet = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
            courant = {
                nom: nomSur(nom || 'document.pdf'),
                url: urlSupabase.origin + '/storage/v1/object/sign/candidate-fiches/',
                module: module || ''
            };
            if (!/\.pdf$/i.test(courant.nom)) courant.nom += '.pdf';
            titre.textContent = courant.nom;
            telecharger.hidden = false;
            montrer('application/pdf', urlObjet, null);
        }).catch(function (error) {
            if (numero === requete) message('Impossible d’ouvrir ce PDF. Vérifiez vos droits puis réessayez.', true);
            throw error;
        });
    }

    window.DoctrineViewer = { openSignedPdf: ouvrirPdfSigne, openSignedDocument: ouvrirDocumentSigne, openOdsSubmission: ouvrirDepotOds, openDrive: ouvrirDrive };

    function fermer() {
        if (!panneau) return;
        requete++;
        if (panneau.open) panneau.close();
        document.body.classList.remove('dv-open');
        libererObjet();
        corps.replaceChildren();
        dossierCourant = null;
        if (dernierFocus && typeof dernierFocus.focus === 'function') dernierFocus.focus();
    }

    document.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (document.body.classList.contains('adm-on') || !auth()) return;
        var cible = e.target;
        if (!cible || typeof cible.closest !== 'function') return;
        var lien = cible.closest('.mod-body a[href], .og-course-links a[href]');
        if (!lien) return;
        var drive = identifier(lien.href);
        if (!drive) return;
        e.preventDefault();
        var ligne = lien.closest('.dossier-item');
       var nomDocument =
    (ligne && ligne.querySelector('.dossier-text')?.textContent?.trim()) ||
    (ligne && ligne.querySelector('label span:first-child')?.textContent?.trim()) ||
    lien.textContent.trim() ||
    'Document';

ouvrir(
    drive,
    nomDocument,
    module ? module.getAttribute('data-mod') : '',
    url.origin + url.pathname
);
        var module = lien.closest('.mod-body[data-mod]');
        var url = new URL(lien.href);
        ouvrir(drive, (libelle && libelle.textContent.trim()) || lien.textContent.trim() || 'Document',
            module ? module.getAttribute('data-mod') : '', url.origin + url.pathname);
    });

    document.addEventListener('doctrine:logout', fermer);
})();
