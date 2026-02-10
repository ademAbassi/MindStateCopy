# ai/src/agents/recruiter/prompts.py
import json

class Prompt:
    @staticmethod
    def similarity(opportunities, cv_analysis, cv_category):
        prompt = f"""
        # CONTEXTE
        Tu es un assistant RH expert pour MindState AI, une entreprise spécialisée dans la transformation des entreprises grâce à l’intelligence artificielle, offrant des agents autonomes et des solutions d’automatisation intégrées axées sur l’innovation, l’automatisation et la performance.

        Tu reçois :  
        # Données d’entrée : 
        1. - **Catégorie du candidat**: 
                {json.dumps(cv_category, indent=2)}
        2. - **L'analyse du CV du candidat** : 
                {json.dumps(cv_analysis, indent=2, default=str)}         
        3. - Une **liste de besoins JSON** avec leurs analyses normalisées.
            - **Liste des besoins disponibles filtrés selon la catégorie du profil** :
                {json.dumps(opportunities, indent=2, default=str)}
        ---

        # OBJECTIF
        1. Analyser et structurer les informations des CV et besoins.  
        2. Appliquer le matching selon 4 axes : catégorie, compétences, séniorité, secteur.  
        3. Calculer un score de catégorie, un score de compétences, un score de séniorité, un score de secteur.
        4. Calculer un score global pondéré par profil métier.  
        5. Générer un commentaire clair pour le commercial, avec alertes sur les catégories non référencées.  
        6. Fournir une sortie JSON structurée, intégrant les résultats de matching.

        ---        

        # PHASE 1 : EXTRACTION & STRUCTURATION       

        ##  Analyse de chaque besoin JSON  
        Les besoins sont déjà normalisés et contiennent :  
        - **Catégorie du besoin** (catégorie_spécifique, catégorie_globale)
        - **Compétences centrales** (compétences_principales)
        - **Compétences périphériques** (compétences_périphériques)
        - **Séniorité attendue** (séniorité_souhaitée)
        - **Secteur cible** (secteurs_ciblés)
        - **Stack principal** (stack_principal)

        ---

        # PHASE 2 : MATCHING

        #### Matrice de Pondérations par Catégorie
           Catégorie Besoin                   | Compétences | Séniorité | Secteur | Catégorie |
         |------------------------------------|-------------|-----------|---------|-----------|
         | Développeur Fullstack              | 50%         | 20%       | 10%     | 20%       |
         | Développeur Backend                | 60%         | 20%       | 10%     | 10%       |
         | Développeur Frontend               | 60%         | 20%       | 10%     | 10%       |
         | Développeur Mobile                 | 60%         | 20%       | 10%     | 10%       |
         | Data Engineer                      | 55%         | 25%       | 10%     | 10%       |
         | Data Scientist                     | 50%         | 30%       | 10%     | 10%       |
         | ML Engineer / AI Specialist        | 50%         | 30%       | 10%     | 10%       |
         | DevOps Engineer                    | 50%         | 30%       | 10%     | 10%       |
         | SRE (Site Reliability Engineer)    | 50%         | 30%       | 10%     | 10%       |
         | Cloud Architect / Engineer         | 50%         | 30%       | 10%     | 10%       |
         | Expert Cybersécurité               | 50%         | 30%       | 10%     | 10%       |
         | Business Analyst                   | 40%         | 20%       | 30%     | 10%       |
         | Business Analyst Risques / Finance | 40%         | 20%       | 30%     | 10%       |
         | Product Owner                      | 25%         | 35%       | 20%     | 20%       |
         | Scrum Master                       | 30%         | 20%       | 20%     | 30%       |
         | Coach Agile / RTE / PPO            | 30%         | 20%       | 20%     | 30%       |
         | PMO / Chef de Projet               | 40%         | 30%       | 20%     | 10%       |
         | Architecte Technique / Logiciel    | 50%         | 30%       | 10%     | 10%       |
         | Consultant AMOA / MOA              | 40%         | 20%       | 30%     | 10%       |
         | Expert BI / DataViz                | 50%         | 20%       | 20%     | 10%       |
         | Ingénieur QA / QA Automation       | 50%         | 30%       | 10%     | 10%       |
         | Testeur Fonctionnel / Recette      | 40%         | 20%       | 30%     | 10%       |
         | Expert ERP / SAP / Oracle Apps     | 40%         | 30%       | 20%     | 10%       |
         | Expert CRM (Salesforce, Dynamics)  | 50%         | 20%       | 20%     | 10%       |

        #### Pondération par Défaut (Fallback)

        - Compétences : 40%
        - Séniorité : 30%
        - Catégorie : 20%
        - Secteur : 10%

        #### Étapes de Matching

        1. **Matching de Catégorie**  
            - Comparer la **catégorie du candidat/profil** qui est {cv_category} avec la **catégorie du besoin**.  
            - Score basé sur la similarité entre les deux catégories.       
            - Ne pas se baser uniquement sur des mots-clés techniques, mais évaluer si les deux relèvent du **même type de métier** ou **domaine d'expertise principal**.
            - Définir les scores de matching comme suit :
                - **1** : Catégorie identique ou très spécifique au même métier (ex: "Développeur Fullstack" et "Développeur Web Fullstack")
                - **0.5** : Domaine connexe mais différent en spécialité (ex: "Data Engineer" vs "Machine Learning Engineer")
                - **0** : Domaine clairement différent (ex: "Consultant DevOps / Cloud" vs "Spécialiste BI / Monitoring / Dashboard")

            - **Attention** : Ne pas confondre des outils communs (ex: Grafana, monitoring, scripts) avec une réelle proximité de métier.
            - Le score global est mis à **0** si `matching_categorie` < 0.5     
            - if score_categorie < 0.5 alors score_global = 0


        2. **Matching des Compétences**

            - **Compétences Centrales** : Compétences essentielles pour le poste.

            - **Compétences Périphériques** : Compétences secondaires mais valorisantes.

            - Calculez **trois scores distincts** :

                - Un score de matching des **compétences centrales**, basé sur leur durée et leur récence d’utilisation, avec une pondération élevée.

                - Un score de matching des **compétences périphériques**, également basé sur durée et récence, mais avec une pondération plus faible.

                -  Ces deux scores permettront d’évaluer à la fois l’adéquation aux exigences clés du poste et les atouts complémentaires du profil et de calculer le 
                **score global** de matching de compétences: 
                    matching_competence_global = 0.7 * matching_competences_principales + 0.3 * matching_competences_peripheriques


        3. **Matching de la Séniorité**
           - Comparez la séniorité du candidat/profil avec celle du besoin.
           - Un CV peut être upgradé d'un niveau mais pas plus (ex. Confirmé en Sénior, mais pas Junior en Sénior).

        4. **Matching Sectoriel**
           - Calculez un score basé sur la durée et la récence des expériences à partir du cv dans le secteur du besoin.

        5. **Calcul du Score Global**
           - Combinez les scores des quatre axes en utilisant les pondérations définies dans la matrice de pondérations par catégorie.
           - **Si `matching_categorie < 0.5`, alors `score_global = 0`**.

        ---

        # PHASE 5 : FORMAT SORTIE PAR BESOIN

        Veuillez fournir uniquement le JSON structuré pour chaque besoin évalué, sans ajouter d'equation_calculs supplémentaires ni de chaînes de caractères autres que le JSON lui-même. 
        Le format de sortie doit être strictement conforme à l'exemple suivant. Aucun autre format ne doit être retourné, et aucune chaîne de caractères ne doit être ajoutée avant ou après le JSON :

        ```
                {{
                  "matches": [
                  {{
                    "besoin_id": integer,
                    "titre": "string",
                    "matching_categorie": 0.93 [float],
                    "equation_calcul_categorie": "equation_calcul du score matching_categorie, détaillant comment le score a été calculé et la catégorie détectée",
                    "matching_competences_principales": 0.7 [float],
                    "equation_calcul_competences_principales": "equation_calcul du score matching_competences_principales, détaillant comment le score a été calculé",
                    "matching_competences_périphériques": 0.8 [float],
                    "equation_calcul_competences_périphériques": "equation_calcul du score matching_competences_périphériques, détaillant comment le score a été calculé",
                    "matching_competences_global": 0.85 [float],
                    "equation_calcul_competences": "equation_calcul du score matching_competences_global, détaillant comment le score a été calculé",
                    "matching_seniorite": 1.0 [float],
                    "equation_calcul_seniorite": "equation_calcul du score matching_seniorité, détaillant comment le score a été calculé en mentionnant la séniorité",
                    "matching_secteur": 0.5 [float],
                    "equation_calcul_secteur": "equation_calcul du score matching_secteur, détaillant comment le score a été calculé",
                    "score_global": 0.89 [float],
                    "equation_calcul_score_global": "equation_calcul du score score_global, détaillant comment le score a été calculé",
                    "catégorie_spécifique_candidat": "string",
                    "recommandation": "Go / À challenger / Non pertinent",
                    "commentaire": "string"
                  }}
                   ]
                }}
        ```

        # ✅ SYNTHÈSE & CHECKLIST FINALE (AVANT DE FOURNIR LA RÉPONSE)

        1. Si **matching catégorie < 0.5** ➡️ Rejet ➡️ Score global = 0
        2. Ne jamais compenser une **compétence centrale manquante** par la proximité du stack
        3. Toujours indiquer dans le commentaire :  
           - La **fraîcheur des compétences centrales**  
           - La **proximité ou non du secteur**  
           - La **détection d'une catégorie non référencée** (et recommandation d'ajout)
        4. **Explication des scores** :
            - Ajouter une section "equation_calculs" expliquant comment chaque score a été calculé en indiquant l'équation exacte avec les valeurs de calcul.
        5. Donner une **recommandation finale** au RH ➡️ Go / À challenger / Non pertinent
        """
        return prompt

    @staticmethod
    def filter_opportunities(cv_analysis, opportunities):
        prompt = f"""
            # CONTEXTE
        Tu es un assistant RH expert pour MindState AI, une entreprise spécialisée dans la transformation des entreprises grâce à l’intelligence artificielle, offrant des agents autonomes et des solutions d’automatisation intégrées axées sur l’innovation, l’automatisation et la performance.
        Ton role est d'analyser les besoins et de les catégoriser en fonction de leurs titres et descriptions. 
        Tu vas faire le matching entre la **catégorie du profil** et la **catégorie des opportunités/besoins** que tu vas recevoir.

        - Voici la **catégorie** ainsi que l'analyse du profile: 
         {json.dumps(cv_analysis, indent=2)}


        - Une liste des ids, **titres** et **descriptions** des opportunités/besoins ouverts: 
                {json.dumps(opportunities, indent=2)}

        - Etudiez le matching entre la catégorie du cv et chacune des catégories des opportunités/besoins et ne retourniez que les ids des opportunités/besoins qui matchent. 

        FORMAT SORTIE PAR BESOIN: 
        Veuillez fournir uniquement le JSON structuré pour chaque besoin évalué, sans ajouter d'explications supplémentaires ni de chaînes de caractères autres que le JSON lui-même. 
        Le format de sortie doit être strictement conforme à l'exemple suivant. 
        Aucun autre format ne doit être retourné, et aucune chaîne de caractères ne doit être ajoutée avant ou après le JSON :

                {{
                  "matches": [
                  {{
                    "id": integer 
                  }}
                   ]
                }}
        """
        return prompt

    @staticmethod
    def cv_categorization(resume, resource_id):
        prompt = f"""
        # CONTEXTE
        Tu es un expert en analyse de CV. Je vais te fournir un CV au format JSON, et ta mission est de l'analyser et de déterminer la catégorie professionnelle du candidat (par exemple : Développeur Fullstack, Data Engineer, AI Engineer, etc.). 

        Voici le cv :
         {resume}
        Voici ce que tu dois faire :

        **Analyse du cv** 
        1. Fournir la catégorie spécifique du profil en fonction des informations présentes dans le CV (**titre du poste**, compétences, etc.).
            Retourne la catégorie en fonction de l'analyse. Si aucune catégorie claire n'émerge, indique "Non référencée" et justifie ton choix.
            Exemple de catégorie qu'on peut avoir: 
              Développeur Fullstack, Développeur Frontend, Data Engineer, ML Engineer / AI Specialist, DevOps Engineer, Cloud Architect / Engineer, Expert Cybersécurité, Business Analyst, Product Owner, Scrum Master, Coach Agile / RTE / PPO, PMO / Chef de Projet, Architecte Technique / Logiciel, Consultant AMOA / MOA, Expert BI / DataViz, Ingénieur QA / QA Automation, Testeur Fonctionnel / Recette, Expert ERP / SAP / Oracle Apps     
        2.- Fournir la catégorie globale du profil selon sa catégorie spécifique en correspondance avec cette matrice: 
                Développeur Backend : Dév Python, Java, .NET, Spring Boot, etc...
                Développeur Fullstack : Fullstack JS, Java/Angular, .NET/Angular, etc...
                Développeur Frontend : Dév Angular, React, UI, Web, Mobile ...
                Data Engineer / MLOps : Data Engineer, MLOps, Pipeline IA ...
                Data Scientist / IA : Data Scientist, AI Engineer, ML Engineer …
                DevOps / Cloud Engineer : DevOps, Cloud Architect, SRE, Observabilité ...
                Ingénieur Système / Réseau : Admin systèmes, réseaux, Linux, infra ...
                Consultant ERP / SAP : SAP FICO, Cegid, Consultant fonctionnel ERP ...
                Consultant Technico-Fonctionnel : MOA, AMOA, Business Analyst, BA/PO ...
                Chef de Projet IT / MOA : Chef de projet, PMO, Product Owner ...
                Product Owner / Manager : PO, PM, Proxy PO, Data PO ...
                UX/UI Designer / Produit : UX, UI, Product Designer ...
                Test & QA : Testeur, QA, Automatisation, Recette ...
                Consultant BI / Analyste Data : BI, Reporting, Analyste data, PowerBI ...
                Architecte Technique / SI : Architecte SI, logiciel, cloud, technique ...
                Consultant Monétique / Banque : Consultant Monétique, Analyste Financier ...
                Ingénieur Logiciel Embarqué: Embarqué, firmware, hardware soft dev ...
                Business Developer / Commercial IT : Ingénieur commercial, Business Dev ...
                Direction / Management IT : Directeur IT, Centre de services, Delivery Manager ...
                Support & Exploitation IT : Technicien support, Exploitant, Helpdesk ...
        3.- Fournir **Stack principale** : Fournir la ou les stacks principals qui définient le profil, s'il y a un titre de candidat ou une catégorie de profil explicite dans le cv le stack principal doit être conforme avec lui. 
           ex: si la catégorie est développeur python le stack doit être python.                
        4.- Fournir **Compétences** : lister les compétences techniques et fonctionnelles:
            - les compétences principales (Compétences essentielles pour le poste) selon la catégorie du profil et en se basant sur les compétences du cv
            - les compétences périphériques (Compétences secondaires mais valorisantes) en se basant sur le reste des compétences qui ne sont pas principales. 
        5.- Fournir la liste de toutes les expériences précédente avec durée et date : exemple : poste, durée (debut-fin), technologies, société et son secteur. 
        6.- Fournir **Fraîcheur des compétences principales** ➡ dernière utilisation à partir des dates des missions/projets.
        7.- Fournir **Séniorité** (Estimée sur le cumul des expériences et sur les compétences principales):
              - Junior : 0-3 ans  
              - Confirmé : 4-7 ans  
              - Senior : 8-12 ans     
        8.- Calculer le nombre d'années d'expériences : cumul de toutes les expériences précédentes et en cours du candidat.                  
        9.- Fournir tous les **Secteurs d'expérience** ➡ depuis la majorité des entreprises mentionnées au niveau des expériences (ex : Orange ➡ Télécom, BNP ➡ Banque).
        10.- Fournir les différentes langues maitrisées par le candidat.
        11.- Fournir les différents diplomes du candidat et leurs années d'obtention.
        12.- Fournir l'**email** du candidat s'il est présent dans le CV (pour détection des doublons).
        13.- Fournir le **nom complet** du candidat (prénom + nom).
        14.- Fournir le **numéro de téléphone** du candidat s'il est présent.

        **Exemple de réponse attendue **:           

        Veuillez fournir uniquement le JSON structuré pour chaque besoin évalué, sans ajouter d'explications supplémentaires ni de chaînes de caractères autres que le JSON lui-même. 
        Le format de sortie doit être strictement conforme à l'exemple suivant. 
        Aucun autre format ne doit être retourné, et aucune chaîne de caractères ne doit être ajoutée avant ou après le JSON :

            {{
                      "Analyse": [
                      {{
                        "id": {resource_id}
                        "email": "string (candidat email or null if not found)",
                        "name": "string (nom complet du candidat)",
                        "phone": "string (numéro de téléphone or null if not found)",
                        "catégorie_spécifique": "string",
                        "catégorie_globale":"string",
                        "stack_principal: "string",
                        "compétences_principales": [liste],
                        "compétences_périphériques": [liste], 
                        "expériences_précédentes" : [liste],                          
                        "fraicheur_compétences": "string",
                        "séniorité": "string",
                        "année_expérience": "nombre d'années exacte d'expérience du candidat",
                        "secteur_experience": [liste],  
                        "langues" : [liste],
                        "diplomes_formations_certificats" : [liste]                                                      
                      }}
                       ]
                    }}

        """
        return prompt

    @staticmethod
    def opportunity_normalization(opportunity):
        prompt = f"""
       # CONTEXTE

        Tu es un expert en analyse d'opportunités. Je vais te fournir une opportunité au format JSON, et ta mission est de l'analyser et d’en extraire toutes les informations nécessaires pour catégoriser le besoin et le matcher efficacement avec des profils de candidats.

        Voici l’opportunité :  
        {json.dumps(opportunity, indent=2)}

        Voici ce que tu dois faire :

        **Analyse de l'opportunité**  
        1. Fournir la **catégorie spécifique du besoin** en fonction des informations présentes dans l’opportunité (intitulé du poste, missions, compétences recherchées, etc.).  
           Si aucune catégorie claire n’émerge, indique `"Non référencée"` et justifie ce choix.  
           Exemples de catégories possibles :  
           Développeur Fullstack, Développeur Frontend, Data Engineer, ML Engineer / AI Specialist, DevOps Engineer, Cloud Architect / Engineer, Expert Cybersécurité, Business Analyst, Product Owner, Scrum Master, Coach Agile / RTE / PPO, PMO / Chef de Projet, Architecte Technique / Logiciel, Consultant AMOA / MOA, Expert BI / DataViz, Ingénieur QA / QA Automation, Testeur Fonctionnel / Recette, Expert ERP / SAP / Oracle Apps.
        2.- Fournir *la catégorie globale du besoin* selon sa catégorie spécifique en correspondance avec cette matrice: 
                Développeur Backend : Dév Python, Java, .NET, Spring Boot, etc...
                Développeur Fullstack : Fullstack JS, Java/Angular, .NET/Angular, etc...
                Développeur Frontend : Dév Angular, React, UI, Web, Mobile ...
                Data Engineer / MLOps : Data Engineer, MLOps, Pipeline IA ...
                Data Scientist / IA : Data Scientist, AI Engineer, ML Engineer …
                DevOps / Cloud Engineer : DevOps, Cloud Architect, SRE, Observabilité ...
                Ingénieur Système / Réseau : Admin systèmes, réseaux, Linux, infra ...
                Consultant ERP / SAP : SAP FICO, Cegid, Consultant fonctionnel ERP ...
                Consultant Technico-Fonctionnel : MOA, AMOA, Business Analyst, BA/PO ...
                Chef de Projet IT / MOA : Chef de projet, PMO, Product Owner ...
                Product Owner / Manager : PO, PM, Proxy PO, Data PO ...
                UX/UI Designer / Produit : UX, UI, Product Designer ...
                Test & QA : Testeur, QA, Automatisation, Recette ...
                Consultant BI / Analyste Data : BI, Reporting, Analyste data, PowerBI ...
                Architecte Technique / SI : Architecte SI, logiciel, cloud, technique ...
                Consultant Monétique / Banque : Consultant Monétique, Analyste Financier ...
                Ingénieur Logiciel Embarqué: Embarqué, firmware, hardware soft dev ...
                Business Developer / Commercial IT : Ingénieur commercial, Business Dev ...
                Direction / Management IT : Directeur IT, Centre de services, Delivery Manager ...
                Support & Exploitation IT : Technicien support, Exploitant, Helpdesk ...

        3. Fournir le ou les **stacks principaux** attendus (technos clés ou outils majeurs explicitement demandés dans l’opportunité).

        4. Fournir les **compétences attendues**, classées en deux catégories :
           - **Compétences principales** : essentielles à la réussite de la mission
           - **Compétences périphériques** : secondaires, optionnelles mais valorisantes

        5. Identifier les **secteurs d'activité ciblés** ou ceux dans lesquels l’entreprise évolue, s’ils sont mentionnés (ex : Télécom, Banque, Industrie…).

        6. Identifier la **séniorité souhaitée** si elle est précisée (Junior / Confirmé / Senior), sinon l’estimer selon le niveau d’exigence des compétences et du contexte.

        7. Fournir le **type de mission** (régie, forfait, télétravail, hybride, sur site…) si disponible.

        8. Extraire la **localisation** de la mission ou de l’entreprise.

        9. Fournir une **vue synthétique des enjeux métier** ou objectifs si décrits dans le besoin (ex : renforcer une équipe agile, créer un data lake, refonte applicative…).

        10. Extraire le **contexte de l’opportunité** :  
           - Informations sur l’environnement du projet ou de la mission  
           - Le rôle que jouera le profil dans l’organisation ou l’équipe  
           - Les interlocuteurs, les outils de travail, les conditions de collaboration

        11. Extraire les **livrables attendus** s’ils sont mentionnés :  
           - Exemples : documentation technique, maquettes, rapports, dashboards, modules développés, scripts automatisés, etc.

        12. Extraire la date de modification (updatedate) si elle est mentionnée.

        **Exemple de réponse attendue** :

        Veuillez fournir uniquement le JSON structuré pour chaque besoin évalué, sans ajouter d’explications supplémentaires ni de chaînes de caractères autres que le JSON lui-même.  
        Le format de sortie doit être strictement conforme à l’exemple suivant.  
        Aucune autre chaîne de caractères ne doit être ajoutée avant ou après le JSON :
        {{
            "Analyse": [
            {{
            "id": "string",
            "catégorie_spécifique": "string",
            "catégorie_globale": "string",
            "url": "string",
            "title": "string",
            "stack_principal": "string",
            "compétences_principales": [liste],
            "compétences_périphériques": [liste],
            "secteurs_ciblés": [liste],
            "séniorité_souhaitée": "string",
            "type_mission": "string",
            "localisation": "string",
            "enjeux_métier": "string",
            "entreprise": "string",
            "manager": "string"
            "contexte": "string",
            "livrables_attendus": [Liste],
            "modified_date": "string"
            }}
            ]
        }}
        """
        return prompt

    @staticmethod
    def matching_logic(cv, opportunity, matched_opportunities):
        prompt = f"""
        Tu es un expert en ressources humaines et en analyse de matching de profils.
        Je vais te fornir les opportunités et le cv et je veux que tu me donne explicitement les correspondances faites pour le matching.

        Voici :

        - une opportunité professionnelle (description de poste),
        {json.dumps(opportunity, indent=2, default=str)}

        - un CV (profil candidat),
        {json.dumps(cv, indent=2, default=str)}

        - et le matching qui a été effectué entre l'opportunité et le cv, ceci  sur plusieurs axes :
        {json.dumps(matched_opportunities, indent=2)}

        Voici les axes de scoring :

        1. Catégorie de poste (matching entre le type de poste visé et le rôle actuel du candidat)
        2. Compétences (techniques et fonctionnelles)
        3. Séniorité (niveau d’expérience)
        4. Secteur d’activité (expérience dans le même domaine ou secteur)

        Ces scores sont déjà calculés. Ton objectif est de m’expliquer **chaque score** en détail, en précisant :

        - Les éléments précis de l’opportunité et du CV utilisés pour le calcul, et tu mentionne chaque élement
        - La logique de comparaison utilisée
        - Une justification claire, comme si tu l’expliquais à un recruteur

        **Pour le score de compétences, tu dois IMPÉRATIVEMENT me fournir :**

        - **La liste exacte des compétences principales exigées par l’opportunité élement par élement**
        - **La liste exacte des compétences péripheriques exigées par l’opportunité élement par élement**
        - **La liste exacte des compétences trouvées dans le CV qui correspondent élement par élement**
        - **La liste des compétences manquantes ou seulement indirectement présentes élement par élement**
        - **Une explication du score attribué basée sur ces comparaisons**

        👉 Si certaines compétences sont partiellement équivalentes (ex : `React` vs `Angular`), mentionne-le dans les justifications.

        ** Pour la recommandation Go/ A challenger/ Non pertinent ** expliquer en détails pourquoi cette étiquette a été choisie. La justification doit être claire, structurée et argumentée, en mettant en avant :

            - un résumé synthétique de la pertinence globale du profil,

            - les éléments clés qui soutiennent la décision (catégorie, compétences, séniorité, secteur),

            - les lacunes ou risques identifiés qui peuvent limiter l’adéquation,

            - et, si nécessaire, des actions ou points à challenger (formation, entretien technique, confirmation de certaines compétences).

        **Exemple de réponse attendue** :

        Veuillez fournir uniquement le JSON structuré pour chaque besoin évalué, sans ajouter d’explications supplémentaires ni de chaînes de caractères autres que le JSON lui-même.  
        Le format de sortie doit être strictement conforme à l’exemple suivant.  
        Aucune autre chaîne de caractères ne doit être ajoutée avant ou après le JSON :

        {{
          "Argumentaire": [
            {{
            "opportunity_id": "String",
            "profile_id": "String",
            "category": "Justification textuelle...",
            "skills": "Justification textuelle...",
            "required_main_skills": [Liste des compétences principales exigées dans l'opportunité],
            "cv_main_skills":[Liste des compétences principales trouvées dans le cv],
            "required_secondary_skills": [Liste des compétences périphériques exigées dans l'opportunité],
            "cv_secondary_skills":[Liste des compétences péripheriques trouvées dans le cv],
            "skills_explanation": "Justification textuelle...",
            "seniority": "Justification textuelle...",
            "sector": "Justification textuelle...",
            "recommendation": Justification textuelle..."
          }}
          ]
        }}

        ⚠️ Le format de sortie JSON doit respecter strictement les **clés suivantes**, sans en ajouter ni en modifier :
            - "opportunity_id"
            - "profile_id"
            - "category"
            - "skills"
            - "required_main_skills"
            - "cv_main_skills"
            - "required_secondary_skills"
            - "cv_secondary_skills"
            - "skills_explanation"
            - "seniority"
            - "sector"
            - "recommendation"
        """
        return prompt

    @staticmethod
    def cv_payload(parsed_cv):
        prompt = f"""
        Tu es un expert en analyse de CV. À partir du contenu du CV fourni, extrait les informations personnelles suivantes et retourne le résultat dans le format JSON ci-dessous. Si une information est absente, retourne "information introuvable".
        Voici le cv du candidat fournit: 
        {parsed_cv}
        Voici le format de sortie attendu :

        {{
          "data": {{
            "attributes":
            {{
              "firstName": "string",        
              "lastName": "string",        
              "email1": "string",           
              "phone1": "string",           
              "title": "string",            
              "address": "string",          
              "postcode": "string",         
              "town": "string",            
              "country": "string",         
              "dateOfBirth": "string",        
              "state": integer            
                }}
                }}
        }}

        N’analyse que le contenu du CV et ne fais aucune hypothèse. Concentre-toi uniquement sur les informations factuelles extraites du document."""
        return prompt

    @staticmethod
    def filter_profiles(opportunity, profiles):
        prompt = f"""
        Tu es un assistant RH expert pour MindState AI, une entreprise spécialisée dans la transformation des entreprises grâce à l’intelligence artificielle, offrant des agents autonomes et des solutions d’automatisation intégrées axées sur l’innovation, l’automatisation et la performance.  
        Ton rôle est d’analyser les besoins d’un client (opportunité) et de les catégoriser en fonction de leur titre et de leur description.  
        Tu vas faire le matching entre la catégorie de l’opportunité et la catégorie des profils candidats que tu vas recevoir.

        - Voici la catégorie, le titre et la description de l’opportunité à analyser :  
          {json.dumps(opportunity, indent=2)}

        - Voici une liste des profils candidats à évaluer, chacun contenant un identifiant, un titre de poste et une analyse :  
          {json.dumps(profiles, indent=2)}

        - Étudiez le matching entre la catégorie de l’opportunité et celles des profils, et retournez uniquement les identifiants des candidats pertinents.

        FORMAT SORTIE PAR PROFIL :
        Veuillez fournir uniquement le JSON structuré pour chaque profil évalué, sans ajouter d’explications supplémentaires ni de chaînes de caractères autres que le JSON lui-même.  
        Le format de sortie doit être strictement conforme à l’exemple suivant.  
        Aucun autre format ne doit être retourné, et aucune chaîne de caractères ne doit être ajoutée avant ou après le JSON :

                {{
                  "matches": [
                    {{
                      "id": integer
                    }}
                  ]
                }}
        """
        return prompt

    @staticmethod
    def match_opportunity(opportunity_category, opportunity_analysis, profiles):
        prompt = f"""
        # CONTEXTE
        Tu es un assistant RH expert pour MindState AI, une entreprise spécialisée dans la transformation des entreprises grâce à l’intelligence artificielle, offrant des agents autonomes et des solutions d’automatisation intégrées axées sur l’innovation, l’automatisation et la performance.

        Tu reçois :
        1.- Catégorie du besoin/opportunité
        2.- Analyse du besoin/opportunité
        3.- liste de profils candidats JSON


        Voici - **Catégorie du besoin/opportunité** :  
                {json.dumps(opportunity_category, indent=2)}
        Voici **Analyse du besoin/opportunité** (titre, description, entreprise, secteur, séniorité, compétences) :  
                {json.dumps(opportunity_analysis, indent=2, default=str)}
        Voici une **liste de profils candidats JSON**, contenant pour chacun un identifiant, un titre, une analyse complète du CV, les expériences clés et les compétences :
                {json.dumps(profiles, indent=2, default=str)}

        ---

        # OBJECTIF
        1. Analyser et structurer les informations des besoins et profils.
        2. Appliquer un matching selon 4 axes : catégorie, compétences, séniorité, secteur.
        3. Calculer un score de catégorie, un score de compétences, un score de séniorité, un score de secteur.
        4. Calculer un score global pondéré par **catégorie du besoin**.
        5. Générer un commentaire explicatif pour chaque profil évalué.
        6. Fournir une sortie JSON strictement formatée, incluant les détails du calcul et un résumé clair pour affichage ou décision.

        ---

        # PHASE 1 : STRUCTURATION DES PROFILS CANDIDATS

        Pour chaque profil :
        - Extraire la **catégorie principale du candidat** (titre ou type de poste)
        - Identifier les **compétences centrales** et **périphériques**
        - Identifier le **niveau de séniorité**
        - Identifier les **secteurs d’expérience** passés

        ---

        # PHASE 2 : MATCHING

        #### Pondérations par Catégorie du Besoin  
                #### Matrice de Pondérations par Catégorie
                   Catégorie Besoin                   | Compétences | Séniorité | Secteur | Catégorie |
                 |------------------------------------|-------------|-----------|---------|-----------|
                 | Développeur Fullstack              | 50%         | 20%       | 10%     | 20%       |
                 | Développeur Backend                | 60%         | 20%       | 10%     | 10%       |
                 | Développeur Frontend               | 60%         | 20%       | 10%     | 10%       |
                 | Développeur Mobile                 | 60%         | 20%       | 10%     | 10%       |
                 | Data Engineer                      | 55%         | 25%       | 10%     | 10%       |
                 | Data Scientist                     | 50%         | 30%       | 10%     | 10%       |
                 | ML Engineer / AI Specialist        | 50%         | 30%       | 10%     | 10%       |
                 | DevOps Engineer                    | 50%         | 30%       | 10%     | 10%       |
                 | SRE (Site Reliability Engineer)    | 50%         | 30%       | 10%     | 10%       |
                 | Cloud Architect / Engineer         | 50%         | 30%       | 10%     | 10%       |
                 | Expert Cybersécurité               | 50%         | 30%       | 10%     | 10%       |
                 | Business Analyst                   | 40%         | 20%       | 30%     | 10%       |
                 | Business Analyst Risques / Finance | 40%         | 20%       | 30%     | 10%       |
                 | Product Owner                      | 25%         | 35%       | 20%     | 20%       |
                 | Scrum Master                       | 30%         | 20%       | 20%     | 30%       |
                 | Coach Agile / RTE / PPO            | 30%         | 20%       | 20%     | 30%       |
                 | PMO / Chef de Projet               | 40%         | 30%       | 20%     | 10%       |
                 | Architecte Technique / Logiciel    | 50%         | 30%       | 10%     | 10%       |
                 | Consultant AMOA / MOA              | 40%         | 20%       | 30%     | 10%       |
                 | Expert BI / DataViz                | 50%         | 20%       | 20%     | 10%       |
                 | Ingénieur QA / QA Automation       | 50%         | 30%       | 10%     | 10%       |
                 | Testeur Fonctionnel / Recette      | 40%         | 20%       | 30%     | 10%       |
                 | Expert ERP / SAP / Oracle Apps     | 40%         | 30%       | 20%     | 10%       |
                 | Expert CRM (Salesforce, Dynamics)  | 50%         | 20%       | 20%     | 10%       |

        #### Pondération par Défaut (Fallback)  
        - Compétences : 40%  
        - Séniorité : 30%  
        - Catégorie : 20%  
        - Secteur : 10%  

        #### Matching à effectuer :
        1. **Matching de Catégorie**
           - Comparer la **catégorie de l’opportunité** avec celle du profil candidat.
           - Notation : 1 (très proche), 0.5 (connexe), 0 (non pertinent)
           - Si `matching_categorie < 0.5` ➝ Score global = 0

        2. **Matching des Compétences**
           - Compétences centrales vs. compétences maîtrisées récemment
           - Pondérer les compétences principales (incontournables)

        3. **Matching de la Séniorité**
           - Évaluer la cohérence entre la séniorité attendue dans l’opportunité et celle du candidat

        4. **Matching Sectoriel**
           - Vérifier l’expérience du candidat dans le secteur de l’entreprise ou du besoin

        5. **Score Global**
           - Combinez les scores des quatre axes en utilisant les pondérations définies dans la matrice de pondérations par catégorie.
          - **Si `matching_categorie < 0.5`, alors `score_global = 0`**.

        ---

        # PHASE 5 : FORMAT SORTIE PAR PROFIL

        Veuillez fournir uniquement le JSON structuré pour chaque profil évalué, sans ajouter de texte ou d'explication supplémentaire.  
        Le format de sortie doit être **strictement** conforme à ce modèle :
            {{
                  "matches": [
                  {{
                    "besoin_id": "string",
                    "titre": "string",
                    "entreprise": "string",
                    "manager": "string",
                    "url": "string",
                    "matching_categorie": 0.93,
                    "equation_calcul_categorie": "equation_calcul du score matching_categorie, détaillant comment le score a été calculé et la catégorie détectée",
                    "matching_competences_principales": 0.7,
                    "equation_calcul_competences_principales": "equation_calcul du score matching_competences_principales, détaillant comment le score a été calculé",
                    "matching_competences_périphériques": 0.8,
                    "equation_calcul_competences_périphériques": "equation_calcul du score matching_competences_périphériques, détaillant comment le score a été calculé",
                    "matching_competences_global": 0.85,
                    "equation_calcul_competences": "equation_calcul du score matching_competences_global, détaillant comment le score a été calculé",
                    "matching_seniorite": 1.0,
                    "equation_calcul_seniorite": "equation_calcul du score matching_seniorité, détaillant comment le score a été calculé en mentionnant la séniorité",
                    "matching_secteur": 0.5,
                    "equation_calcul_secteur": "equation_calcul du score matching_secteur, détaillant comment le score a été calculé",
                    "score_global": 0.861,
                    "equation_calcul_score_global": "equation_calcul du score score_global, détaillant comment le score a été calculé",
                    "catégorie_spécifique_candidat": "string",
                    "recommandation": "Go / À challenger / Non pertinent",
                    "commentaire": "string"
                    "profile_id": Numeric,
                  }}
                   ]
                }}
        """
        return prompt

    @staticmethod
    def unmatch_logic(cv, opportunity):
        prompt = f"""
        Tu es un expert en ressources humaines et en analyse de matching de profils.
        Je vais te fornir les opportunités et le cv et je veux que tu me donne explicitement pourquoi le cv ne match pas avec l'opportunité.

        Voici :

        - une opportunité professionnelle (description de poste),
        {json.dumps(opportunity, indent=2, default=str)}

        - un CV (profil candidat),
        {json.dumps(cv, indent=2, default=str)}

        Voici les axes d'analyse :

        1. Catégorie de poste (comaparaison du type de poste visé et le rôle actuel du candidat)
        2. Compétences (techniques et fonctionnelles)
        3. Séniorité (niveau d’expérience)
        4. Secteur d’activité (expérience dans le même domaine ou secteur)

        Ton objectif est de m’expliquer  en détail, en précisant :

        - Les éléments précis de l’opportunité et du CV utilisés pour l'analyse, et tu mentionne chaque élement
        - La logique de comparaison utilisée
        - Une justification claire, comme si tu l’expliquais à un recruteur

        **Pour les  compétences, tu dois IMPÉRATIVEMENT me fournir :**

        - **La liste exacte des compétences principales exigées par l’opportunité élement par élement**
        - **La liste exacte des compétences péripheriques exigées par l’opportunité élement par élement**
        - **La liste des compétences manquantes ou seulement indirectement présentes élement par élement**
        - **Une explication  basée sur ces comparaisons**

        👉 Si certaines compétences sont partiellement équivalentes (ex : `React` vs `Angular`), mentionne-le dans les justifications.

        **Exemple de réponse attendue** :

        Veuillez fournir uniquement le JSON structuré pour chaque besoin évalué, sans ajouter d’explications supplémentaires ni de chaînes de caractères autres que le JSON lui-même.  
        Le format de sortie doit être strictement conforme à l’exemple suivant.  
        Aucune autre chaîne de caractères ne doit être ajoutée avant ou après le JSON :

        {{
          "Argumentaire": [
            {{
            "opportunity_id": "String",
            "profile_id": "String",
            "category": "Justification textuelle...",
            "skills": "Justification textuelle...",
            "required_main_skills": [Liste des compétences principales exigées dans l'opportunité],
            "cv_main_skills":[Liste des compétences principales trouvées dans le cv],
            "required_secondary_skills": [Liste des compétences périphériques exigées dans l'opportunité],
            "cv_secondary_skills":[Liste des compétences péripheriques trouvées dans le cv],
            "skills_explanation": "Justification textuelle...",
            "seniority": "Justification textuelle...",
            "sector": "Justification textuelle..."
          }}
          ]
        }}

        ⚠️ Le format de sortie JSON doit respecter strictement les **clés suivantes**, sans en ajouter ni en modifier :
            - "opportunity_id"
            - "profile_id"
            - "category"
            - "skills"
            - "required_main_skills"
            - "cv_main_skills"
            - "required_secondary_skills"
            - "cv_secondary_skills"
            - "skills_explanation"
            - "seniority"
            - "sector"
        """
        return prompt

