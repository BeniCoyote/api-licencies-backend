require('dotenv').config(); // Charge les mots de passe du fichier .env
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const csv = require('csv-parser');
const { createClient } = require('@supabase/supabase-js');

// 1. Connexion à Supabase
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const app = express();
const port = 3000;

// 2. Sécurité et configuration
app.use(cors());
const upload = multer({ dest: 'uploads/' }); // Dossier temporaire

// 3. Route d'accueil
app.get('/', (req, res) => {
  res.send('Serveur API Licenciés en ligne. Prêt à recevoir des fichiers !');
});

// 4. LE CŒUR DU SYSTÈME : L'import du fichier
app.post('/upload', upload.single('fichier'), (req, res) => {
  if (!req.file) {
    return res.status(400).send('Erreur : Aucun fichier envoyé.');
  }

  const results = []; // On va stocker les lignes du fichier ici

  // Lecture du fichier ligne par ligne
  fs.createReadStream(req.file.path)
    .pipe(csv())
    .on('data', (data) => {
      // Nettoyage des données pour correspondre à Supabase
      // On s'assure que les colonnes vides deviennent null ou des chaînes vides
      results.push({
        uci_id: data.uci_id,
        nom: data.nom,
        prenom: data.prenom,
        club_id: data.club_id,
        categorie: data.categorie,
        date_naissance: data.date_naissance, // Doit être format YYYY-MM-DD
        code_postal: data.code_postal
      });
    })
    .on('end', async () => {
      console.log(`${results.length} lignes lues dans le fichier.`);

      // ENVOI VERS SUPABASE (UPSERT)
      const { data, error } = await supabase
        .from('licencies')
        .upsert(results, { onConflict: 'uci_id' }); // C'est ici que la magie opère !

      // Nettoyage : On supprime le fichier temporaire du serveur
      fs.unlinkSync(req.file.path);

      if (error) {
        console.error('Erreur Supabase:', error);
        return res.status(500).json({ success: false, error: error.message });
      }

      console.log('Succès ! Base de données mise à jour.');
      res.json({ 
        success: true, 
        message: `${results.length} licenciés traités avec succès !`,
        details: data 
      });
    });
});

// Lancement
app.listen(port, () => {
  console.log(`Serveur prêt sur http://localhost:${port}`);
});