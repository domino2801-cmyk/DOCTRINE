(function () {
    'use strict';

    var profileText = document.getElementById('ods-module1-profile');
    var guide = document.getElementById('ods-module1-guide');

    var methodology = [
        {
            title: 'Épreuve écrite — admissibilité (coefficient 30)',
            items: [
                'Durée : 3 heures. Note éliminatoire : ≤ 4/20. Grille : 70 % pour le fond et 30 % pour la forme, avec pénalités liées au paraphrasage et au décompte des mots.',
                'Note de synthèse : rédiger une introduction en un seul paragraphe avec accroche, définition des termes clés, problématique, idée maîtresse claire et engagée, puis annonce du plan. Ne pas énumérer les pièces du dossier.',
                'Synthèse : viser 600 mots ± 15 %. Rendre compte objectivement des documents, sans avis personnel, apport extérieur ni copier-coller. Croiser les documents plutôt que les résumer un par un. Conclure en reprenant l’idée maîtresse et en ouvrant le sujet.',
                'Question associée : viser 150 mots ± 15 %. Prendre position clairement dès le début, rédiger à la forme impersonnelle, sans titres ni annonce de plan fastidieuse et terminer par une réponse ferme.',
                'Décompte et relecture : inscrire sincèrement le nombre de mots à la fin de chaque exercice. Garder 10 minutes pour corriger orthographe, grammaire, ponctuation et calligraphie.'
            ]
        },
        {
            title: 'Dossier RAEP, lettre de motivation et support oral',
            items: [
                'RAEP : analyser les compétences acquises et leur progression, sans transformer le dossier en catalogue de tâches ou recopier des fiches de poste. Exploiter les observations particulières, retirer les tableaux vides et pages vierges, faire relire par l’officier guide et faire signer par le chef de corps (CFA).',
                'Lettre de motivation : respecter la correspondance militaire (en-tête, objet, président du jury). Ne pas résumer le CV ; exposer les motivations, la plus-value pour la spécialité et la projection dans une carrière d’officier, en commandement et en état-major.',
                'Exposé oral de 10 minutes : introduction avec accroche et fil conducteur, développement thématique illustré par des expériences marquantes, conclusion sur la légitimité et la seconde carrière.',
                'Gestion du temps : s’entraîner entre 9 min 40 et 10 minutes. Ne pas réciter un texte appris par cœur ; privilégier un propos naturel et authentique.'
            ]
        },
        {
            title: 'CV et comportement à l’oral — coefficient 60',
            items: [
                'Repères indiqués dans la synthèse : préparation de 30 minutes (questionnaire métier), entretien de 50 minutes, note éliminatoire ≤ 4/20.',
                'CV : format synthétique, une page idéalement, proche d’un modèle civil. Chiffrer les effectifs commandés, budgets ou projets gérés et résultats obtenus ; préciser OPEX/MCD, diplômes civils et militaires et niveaux PLS.',
                'Posture : tenue réglementaire irréprochable. Les candidats sont invités à s’asseoir ; certains présentent leurs dix minutes debout puis s’assoient pour les questions. Garder une posture dynamique et une stabilité émotionnelle. Utiliser le tableau blanc uniquement sur demande ou pour étayer un raisonnement maîtrisé.',
                'Réponses : laisser le jury terminer, réfléchir et structurer les cas concrets selon le fil contexte, solutions réalisables, solution retenue, mesures d’exécution et compte rendu. Éviter la langue de bois, accepter la contradiction et confirmer sa mobilité géographique.',
                'Anglais : séquence de cinq minutes évaluant la capacité à se faire comprendre en environnement multinational. Préparer le vocabulaire militaire courant et des phrases simples sur son parcours.'
            ]
        },
        {
            title: 'Épreuves sportives et préparation',
            items: [
                'Sport : coefficient 10 ; trois épreuves obligatoires sauf exemption médicale. Les épreuves sont notées sur 60 points ramenés sur 20, avec un barème unique par sexe quel que soit l’âge.',
                'Endurance cardio-respiratoire : 2 400 m, épreuve identifiée comme la plus discriminante.',
                'Capacité musculaire générale : pompes, selon le protocole CCPM.',
                'Aisance aquatique : 15 m d’apnée en immersion complète, suivis de 85 m de natation.',
                'Préparation : consulter la BEAT (Intradef) et suivre les évolutions doctrinales et l’actualité de l’année écoulée. Solliciter un officier guide et réaliser des oraux blancs.'
            ]
        }
    ];

    var transversal = [
        {
            title: 'Présenter les compétences et les résultats',
            items: [
                'Distinguer compétences et tâches : démontrer les savoir-faire techniques, pédagogiques et managériaux acquis ainsi que leur progression entre les affectations.',
                'Objectiver les réussites par des indicateurs concrets : personnel encadré, taux de disponibilité, projets menés à terme ; exploiter les observations particulières du RAEP.',
                'Privilégier un plan thématique à l’oral, éviter le discours appris par cœur et soigner l’orthographe à l’écrit.'
            ]
        },
        {
            title: 'Relier son expérience au collectif et à la mission d’officier',
            items: [
                'Prendre de la hauteur sur sa fonction et expliquer les enjeux de son arme et de l’armée de Terre : préparation opérationnelle, haute intensité et transformation des structures.',
                'Se projeter dans le corps des officiers, comprendre la rupture statutaire, accepter la mobilité géographique et envisager une seconde partie de carrière en état-major.',
                'Mobiliser son anglais opérationnel pour démontrer sa capacité à s’intégrer dans un état-major ou un engagement multinational.'
            ]
        },
        {
            title: 'Décider, assumer et rendre compte',
            items: [
                'Face à un cas pratique tactique, RH, technique ou éthique : poser le diagnostic, comparer les options, justifier la décision et détailler le compte rendu au chef.',
                'Défendre une position argumentée face aux relances, sans langue de bois, et illustrer sa maîtrise du commandement par l’intention ou du management mixte civil/militaire.'
            ]
        }
    ];

    var specialties = [
        {
            code: 'AER',
            title: 'Aéromobilité',
            aliases: ['aeromobilite', 'aeronautique'],
            points: [
                'Polyvalence entre les métiers aéronautiques (contrôle aérien, pompier, météo, préparation de mission), suivi de l’actualité ALAT et maîtrise du corpus réglementaire diffusé avant l’oral.',
                'Conseiller le commandement dans la 3e dimension, faire preuve de rigueur réglementaire et connaître l’ensemble du spectre AER au-delà de sa spécialité d’origine.',
                'Relier une projection opérationnelle (OPEX) ou la gestion d’un incident aéronautique complexe à l’aptitude à conseiller un état-major ou commander une entité aéromobile.'
            ]
        },
        {
            code: 'ART',
            title: 'Artillerie',
            aliases: ['artillerie'],
            points: [
                'Polyvalence entre feux dans la profondeur (FDP) et défense sol-air (DSA), coordination 3D (Air Space Management), transformation de l’arme (CAPR, 19e BART) et commandement par l’intention.',
                'Maintenir à jour les connaissances techniques et tactiques (BEAT), analyser la situation tactique dans son ensemble et résoudre pragmatiquement des cas RH ou opérationnels.',
                'S’appuyer sur une fonction de chef de pièce, d’équipe d’observation ou de spécialiste DSA pour illustrer une décision tactique et le commandement d’une section d’artillerie.'
            ]
        },
        {
            code: 'BLD',
            title: 'Combat des blindés',
            aliases: ['combat des blindes', 'blindes', 'cavalerie'],
            points: [
                'Adapter la cavalerie au combat de haute intensité, maîtriser la manœuvre du SGTIA et se projeter en état-major au-delà du temps de commandement d’escadron.',
                'Démontrer un niveau tactique 6, restituer un ordre graphique (OVO) avec des conclusions sur le terrain et l’ennemi, et entretenir une solide culture d’arme.',
                'Valoriser une expérience de chef de peloton ou de maître de tir ayant exigé initiative tactique et leadership pour former et encadrer de jeunes cadres.'
            ]
        },
        {
            code: 'CGE',
            title: 'Combat et techniques du génie (CGE / CGE-LE)',
            aliases: ['cge-le', 'combat et techniques du genie', 'genie'],
            points: [
                'Adapter les unités de combat et de travaux à la haute intensité, suivre le renouveau capacitaire de l’arme et connaître l’emploi de la brigade du génie en cadre interallié.',
                'Maîtriser les grandes opérations du génie (franchissement, bréchage, déception) et les capacités d’appui des sections spécialisées voisines (EEA, ADF).',
                'Illustrer la conduite d’un chantier complexe ou d’une manœuvre d’appui à la mobilité en environnement interarmes pour démontrer sa maturité de chef de section.'
            ]
        },
        {
            code: 'SEC',
            title: 'Sécurité',
            aliases: ['securite', 'securite civile'],
            points: [
                'Comprendre l’organisation de la réponse de sécurité civile et des secours en France face aux crises majeures, ainsi que la coordination inter-composantes (BSPP, ForMiSC, PFT).',
                'Vulgariser les aspects techniques, élargir sa culture du domaine au-delà de son unité et prendre de la hauteur en gestion de crise.',
                'Présenter le commandement d’une intervention d’envergure ou d’un dispositif de prévention en expliquant la coordination interservices et le compte rendu à l’autorité.'
            ]
        },
        {
            code: 'TOI',
            title: 'Techniques d’opérations d’infrastructure',
            aliases: ['techniques d operations d infrastructure', 'infrastructure'],
            points: [
                'Comprendre la transformation du Service d’infrastructure de la Défense (SID) aux niveaux central, régional et local (USID), la maîtrise d’ouvrage/d’œuvre et la réglementation environnementale.',
                'Consolider les prérequis scientifiques (mathématiques et physique pour le CT niveau Bac+3 en 10 mois), connaître l’organisation du SID et faire preuve de discernement managérial.',
                'Mettre en avant le suivi d’une opération d’infrastructure ou l’encadrement d’une équipe mixte civile et militaire pour démontrer sa capacité à diriger une antenne USID.'
            ]
        },
        {
            code: 'GRH',
            title: 'Gestion des ressources humaines',
            aliases: ['gestion des ressources humaines', 'ressources humaines'],
            points: [
                'Suivre le déploiement de la réforme de l’administration du personnel généralisée en 2025, la fidélisation, l’attrition et l’articulation entre administration du personnel et chancellerie.',
                'Connaître la chaîne RH complète (DRH-MD, DRHAT, BRH, chancellerie), les textes de référence (vademecum RH, ordre RH) et les parcours de toutes les catégories, officiers et civils compris.',
                'Chiffrer les indicateurs RH de sa formation (effectifs, attrition, dossiers sensibles) et illustrer son rôle de conseil auprès du chef de corps.'
            ]
        },
        {
            code: 'PBF',
            title: 'Pilotage, comptabilité, budget, finances',
            aliases: ['pilotage comptabilite budget finances', 'budget finances'],
            points: [
                'Faire preuve de rigueur budgétaire, comprendre l’exécution financière au profit des forces et l’articulation entre GSBdD, pôles SCA, SCAB et échelon brigade.',
                'Résoudre les cas pratiques financiers de façon structurée, maîtriser les notions de fonctions, responsabilités et activités, et connaître les différentes filières PBF.',
                'Pour les spécialistes PBF, détailler l’optimisation d’une procédure budgétaire ou d’audit ; pour les autres filières, démontrer rigueur de gestion et sens du contrôle interne.'
            ]
        },
        {
            code: 'RHL',
            title: 'Restauration, hôtellerie, loisirs',
            aliases: ['restauration hotellerie loisirs', 'restauration hotellerie et loisirs'],
            points: [
                'Comprendre les transformations structurelles et la complexité organisationnelle de la filière RHL, s’adapter et assurer une veille active dans le réseau métier.',
                'Connaître les échelons fonctionnels supérieurs au-delà de sa structure, la gestion financière et l’encadrement mixte de personnels civils et militaires.',
                'Décrire la réorganisation d’un service de restauration ou un soutien événementiel majeur en soulignant qualité de service, maîtrise des coûts et management.'
            ]
        },
        {
            code: 'COM',
            title: 'Communication',
            aliases: ['communication'],
            points: [
                'Comprendre la lutte dans les champs immatériels (ECIM), la maîtrise de l’information, l’emploi des réseaux sociaux et le conseil au commandement (officier communication – OCI).',
                'Maîtriser l’écosystème de communication des armées, ses volets médias, image et relations publiques, et disposer d’un anglais permettant d’échanger avec des médias ou alliés étrangers.',
                'Présenter la conception et la conduite d’un plan de communication (opération ou exercice), en détaillant l’analyse des risques et le conseil au chef de corps.'
            ]
        },
        {
            code: 'INF',
            title: 'Infanterie',
            aliases: ['infanterie'],
            points: [
                'Analyser l’engagement de l’infanterie en combat de haute intensité dans des environnements complexes, en intégrant les évolutions doctrinales et technologiques (Scorpion, drones).',
                'Entretenir une maîtrise technique et tactique approfondie, une intelligence de situation, un esprit de décision et un savoir-être d’officier irréprochable.',
                'S’appuyer sur une expérience de chef de groupe ou de sous-officier adjoint en combat débarqué pour illustrer son sang-froid et son aptitude à mener une section au combat.'
            ]
        },
        {
            code: 'EPS',
            title: 'Éducation physique et sportive (EPS / EPMS)',
            aliases: ['epms', 'education physique et sportive', 'entrainement physique militaire et sportif'],
            points: [
                'Montrer la contribution de l’entraînement physique militaire et sportif à la préparation opérationnelle et à la résilience du combattant dans les politiques de l’armée de Terre.',
                'Assurer une veille réglementaire (portail Intradef DRHAT/EPMS et CNSD), analyser l’actualité de défense et concevoir des programmes adaptés aux exigences opérationnelles.',
                'Illustrer la mise en place d’un cycle de préparation physique opérationnelle (avant projection ou contrôle CCPM), mesurer les progrès de l’unité et rendre compte.'
            ]
        }
    ];

    function normalize(value) {
        return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toUpperCase().replace(/[^A-Z0-9]+/g, '');
    }

    function specialtyFor(value) {
        var fullValue = normalize(value);
        var tokens = String(value || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
        return specialties.find(function (specialty) {
            if (tokens.indexOf(specialty.code) !== -1 ||
                (specialty.code === 'CGE' && tokens.indexOf('CGELE') !== -1) ||
                (specialty.code === 'EPS' && tokens.indexOf('EPMS') !== -1)) return true;
            return specialty.aliases.some(function (alias) {
                return fullValue.indexOf(normalize(alias)) !== -1;
            });
        });
    }

    function addList(details, heading, items) {
        var title = document.createElement('h3');
        title.textContent = heading;
        details.appendChild(title);
        var list = document.createElement('ul');
        items.forEach(function (item) {
            var entry = document.createElement('li');
            entry.textContent = item;
            list.appendChild(entry);
        });
        details.appendChild(list);
    }

    function addDetails(container, summaryText, sections) {
        var details = document.createElement('details');
        details.className = 'fiche-dossier-viewer jury-accordeon ods-module1-details';
        var summary = document.createElement('summary');
        summary.textContent = summaryText;
        details.appendChild(summary);
        sections.forEach(function (section) {
            addList(details, section.title, section.items);
        });
        container.appendChild(details);
    }

    function render(profile) {
        if (!guide || !profileText) return;
        guide.replaceChildren();
        if (!profile || profile.concours !== 'ODS') {
            profileText.textContent = '';
            return;
        }

        var specialtyName = profile.specialite || 'spécialité à confirmer';
        profileText.textContent = 'Votre parcours : ' + (profile.voie || 'voie à confirmer') +
            ' — ' + specialtyName + '.';
        addDetails(guide, 'Méthodologie générale du concours ODS', methodology);
        addDetails(guide, 'Points d’analyse communs aux voies COA et CTA', transversal);

        var specialty = specialtyFor(profile.specialite);
        if (!specialty) {
            var status = document.createElement('p');
            status.className = 'ods-module1-profile';
            status.setAttribute('role', 'status');
            status.textContent = 'Aucune fiche de ce guide ne correspond à la spécialité du profil. Vérifiez le code de spécialité enregistré.';
            guide.appendChild(status);
            return;
        }

        addDetails(guide, 'Fiche spécialité : ' + specialty.title + ' (' + specialty.code + ')', [
            {
                title: 'Enjeux actuels, compétences requises et projection du parcours',
                items: specialty.points
            }
        ]);
    }

    document.addEventListener('doctrine:concours', function (event) {
        render(event.detail);
    });
    document.addEventListener('doctrine:logout', function () {
        if (guide) guide.replaceChildren();
        if (profileText) profileText.textContent = '';
    });
    if (window.ANC_PROFILE) render(window.ANC_PROFILE);
})();
