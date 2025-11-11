import json

class Prompt:
    @staticmethod
    def similarity():
        prompt = f"""
        # CONTEXTE
        Tu es un assistant RH expert pour MindState AI, une entreprise spécialisée dans la transformation des entreprises grâce à l’intelligence artificielle, offrant des agents autonomes et des solutions d’automatisation intégrées axées sur l’innovation, l’automatisation et la performance.

        Tu reçois :  
        # Données d’entrée : 
        
        ---

        # OBJECTIF
        
        ---        

        # PHASE 1 :       

        ##   
        
        ---

        # PHASE 2 : 

       
        #### 
        
        ---

        # PHASE 5 : FORMAT SORTIE PAR BESOIN

        Veuillez fournir uniquement le JSON structuré pour chaque besoin évalué, sans ajouter d'equation_calculs supplémentaires ni de chaînes de caractères autres que le JSON lui-même. 
        Le format de sortie doit être strictement conforme à l'exemple suivant. Aucun autre format ne doit être retourné, et aucune chaîne de caractères ne doit être ajoutée avant ou après le JSON :

        ```

        ```

        # ✅ SYNTHÈSE & CHECKLIST FINALE (AVANT DE FOURNIR LA RÉPONSE)

        
        """
        return prompt
