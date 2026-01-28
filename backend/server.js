const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const cors = require('cors');
const bcrypt = require('bcrypt');
const { spawn } = require('child_process');
const fs = require('fs');
const csv = require('csv-parser');

const app = express();
const port = 3000;
const saltRounds = 10;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORRECTED: Serve static files (like CSS, images if any) from the frontend directory
app.use(express.static(path.join(__dirname, '..', 'frontend')));


const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'aquaintel_db',
  password: 'Maha_251', // IMPORTANT: Change this!
  port: 5432,
});

// --- AI Prediction Helper Function ---
function getAIPrediction(script, args) {
    return new Promise((resolve, reject) => {
        // Run the python script from the project's root directory for correct pathing
        const pythonProcess = spawn('python', [script, ...args], { cwd: path.join(__dirname, '..') });
        
        let result = '';
        let error = '';

        pythonProcess.stdout.on('data', (data) => { result += data.toString(); });
        pythonProcess.stderr.on('data', (data) => { error += data.toString(); });

        pythonProcess.on('close', (code) => {
            if (code !== 0) {
                return reject(new Error(`Python script error: ${error}`));
            }
            try {
                resolve(JSON.parse(result));
            } catch (e) {
                reject(new Error('Failed to parse Python script output.'));
            }
        });
    });
}

// --- AUTHENTICATION API (UNCHANGED) ---
app.post('/api/signup/citizen', async (req, res) => {
    const { fullName, phoneNumber, aadharNumber, address } = req.body;
    try {
        const existingUser = await pool.query("SELECT * FROM users WHERE phone_number = $1", [phoneNumber]);
        if (existingUser.rows.length > 0) {
            return res.status(409).json({ success: false, message: 'A user with this phone number already exists.' });
        }
        const newUser = await pool.query(
            "INSERT INTO users (full_name, phone_number, aadhar_number, address, role, is_approved, user_id) VALUES ($1, $2, $3, $4, 'citizen', TRUE, $2) RETURNING id",
            [fullName, phoneNumber, aadharNumber, address]
        );
        res.status(201).json({ success: true, message: 'Citizen registered successfully!', userId: newUser.rows[0].id });
    } catch (err) {
        console.error('Signup Error:', err);
        res.status(500).json({ success: false, message: 'An unexpected server error occurred.' });
    }
});

app.post('/api/signup/authority', async (req, res) => {
    const { fullName, email, employeeId, designation, jurisdiction, password } = req.body;
    try {
        const existingUser = await pool.query("SELECT * FROM users WHERE user_id = $1 OR email = $2", [employeeId, email]);
        if (existingUser.rows.length > 0) {
            return res.status(409).json({ success: false, message: 'An authority with this Employee ID or Email already exists.' });
        }
        const salt = await bcrypt.genSalt(saltRounds);
        const passwordHash = await bcrypt.hash(password, salt);
        
        const newUser = await pool.query(
            `INSERT INTO users (full_name, email, employee_id, designation, jurisdiction, password_hash, role, user_id, is_approved) 
             VALUES ($1, $2, $3, $4, $5, $6, 'authority', $7, TRUE) RETURNING id`,
            [fullName, email, employeeId, designation, jurisdiction, passwordHash, employeeId]
        );
        res.status(201).json({ success: true, message: 'Authority account created successfully.', userId: newUser.rows[0].id });
    } catch (err) {
        console.error('Signup Error:', err);
        res.status(500).json({ success: false, message: 'An unexpected server error occurred.' });
    }
});

app.post('/api/signup/admin', async (req, res) => {
    const { fullName, adminId, password } = req.body;
     try {
        const existingUser = await pool.query("SELECT * FROM users WHERE user_id = $1", [adminId]);
        if (existingUser.rows.length > 0) {
            return res.status(409).json({ success: false, message: 'An admin with this ID already exists.' });
        }
        const salt = await bcrypt.genSalt(saltRounds);
        const passwordHash = await bcrypt.hash(password, salt);
        const newUser = await pool.query(
            `INSERT INTO users (full_name, user_id, password_hash, role, is_approved) 
             VALUES ($1, $2, $3, 'admin', TRUE) RETURNING id`,
            [fullName, adminId, passwordHash]
        );
        res.status(201).json({ success: true, message: 'Admin account created successfully.', userId: newUser.rows[0].id });
    } catch (err) {
        console.error('Signup Error:', err);
        res.status(500).json({ success: false, message: 'An unexpected server error occurred.' });
    }
});

app.post('/api/login/citizen', async (req, res) => {
    const { phoneNumber } = req.body;
    try {
        const user = await pool.query("SELECT * FROM users WHERE phone_number = $1 AND role = 'citizen'", [phoneNumber]);

        if (user.rows.length === 0) {
            return res.status(401).json({ success: false, message: 'Phone number not registered.' });
        }
        res.json({ success: true, message: 'OTP sent (simulation). Login successful.', user: { name: user.rows[0].full_name, role: 'citizen' } });
    } catch (err) {
        console.error('Login Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

app.post('/api/login/authority', async (req, res) => {
    const { authorityId, password } = req.body;
    try {
        const userResult = await pool.query("SELECT * FROM users WHERE user_id = $1 AND role = 'authority'", [authorityId]);

        if (userResult.rows.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid Authority ID or password.' });
        }

        const user = userResult.rows[0];
        const isMatch = await bcrypt.compare(password, user.password_hash);

        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Invalid Authority ID or password.' });
        }
        
        res.json({ success: true, message: 'Login successful.', user: { name: user.full_name, role: 'authority' } });
    } catch (err) {
        console.error('Login Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

app.post('/api/login/admin', async (req, res) => {
    const { adminId, password } = req.body;
    try {
        const userResult = await pool.query("SELECT * FROM users WHERE user_id = $1 AND role = 'admin'", [adminId]);

        if (userResult.rows.length === 0) {
            return res.status(401).json({ success: false, message: 'Invalid Admin ID or password.' });
        }

        const user = userResult.rows[0];
        const isMatch = await bcrypt.compare(password, user.password_hash);

        if (!isMatch) {
            return res.status(401).json({ success: false, message: 'Invalid Admin ID or password.' });
        }
        
        res.json({ success: true, message: 'Login successful.', user: { name: user.full_name, role: 'admin' } });
    } catch (err) {
        console.error('Login Error:', err);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});



// --- REAL-TIME AI PREDICTION ENDPOINTS ---

app.post('/api/predict/symptoms', async (req, res) => {
    const { symptoms } = req.body;
    if (!symptoms) { return res.status(400).json({ success: false, message: 'Symptom text is required.' }); }
    try {
        const result = await getAIPrediction('ai_ml/ai_ml.py', ['predict_symptom', symptoms]);
        if (result.error) {
            throw new Error(result.error);
        }
        const predictedDisease = result.prediction;
        const guidance = get_awareness_guidance(predictedDisease);
        res.json({ success: true, prediction: predictedDisease, guidance: guidance });
    } catch (error) {
        console.error("Symptom prediction error:", error);
        res.status(500).json({ success: false, message: "Could not process symptom report."});
    }
});

app.get('/api/predict/water-quality', async (req, res) => {
    try {
        const sampleFeatures = {
            "columns": ["ph", "Hardness", "Solids", "Chloramines", "Sulfate", "Conductivity", "Organic_carbon", "Trihalomethanes", "Turbidity"],
            "data": [[7.0, 204, 20791, 7.3, 368, 564, 10.3, 86.9, 2.9]]
        };
        const result = await getAIPrediction('ai_ml/ai_ml.py', ['predict_water_quality', JSON.stringify(sampleFeatures)]);
        if (result.error) throw new Error(result.error);
        const status = result.potability === 1 ? 'Safe' : 'Unsafe';
        const message = result.potability === 1 ? 'Water in your area is likely safe to drink.' : 'Water in your area is potentially unsafe. Boil before drinking.';
        res.json({ success: true, status, message });
    } catch (error) {
        console.error("Water quality prediction error:", error);
        res.status(500).json({ success: false, message: "Could not predict water quality."});
    }
});

app.get('/api/news', async (req, res) => {
    const newsItems = [
        { id: 1, title: "WHO recommends boiling water for at least 1 minute", text: "The World Health Organization has issued new guidelines...", source: "World Health Organization" },
        { id: 2, title: "Drinking lemon water cures Cholera instantly", text: "A viral message claims that lemon water is a miracle cure...", source: "WhatsApp Forward" },
    ];
    try {
        const verifiedNews = [];
        for (const item of newsItems) {
            const result = await getAIPrediction('ai_ml/ai_ml.py', ['predict_fake_news', item.text]);
            const label = result.label === 'REAL' ? 'Verified' : 'Unverified';
            verifiedNews.push({ ...item, label });
        }
        res.json({ success: true, news: verifiedNews });
    } catch (error) {
        console.error("News verification error:", error);
        res.status(500).json({ success: false, message: "Could not verify news articles."});
    }
});

app.get('/api/hotspots', (req, res) => {
    const hotspots = [];
    const regionCoords = {
        "North": { lat: 28.6139, lon: 77.2090 },
        "South": { lat: 13.0827, lon: 80.2707 },
        "East": { lat: 22.5726, lon: 88.3639 },
        "West": { lat: 19.0760, lon: 72.8777 },
        "Central": { lat: 21.1458, lon: 79.0882 },
    };
    const filePath = path.join(__dirname, '..', 'ai_ml', 'data', 'raw', 'water_pollution_disease.csv');
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => {
          const cholera = parseInt(row["Cholera Cases per 100,000 people"], 10);
          const typhoid = parseInt(row["Typhoid Cases per 100,000 people"], 10);
          const region = row.Region;
          if (region && regionCoords[region]) {
              if (cholera > 30) {
                  hotspots.push({
                      lat: regionCoords[region].lat + (Math.random() - 0.5) * 0.5,
                      lon: regionCoords[region].lon + (Math.random() - 0.5) * 0.5,
                      disease: 'Cholera',
                      cases: cholera,
                      risk: 'high'
                  });
              }
              if (typhoid > 40) {
                  hotspots.push({
                      lat: regionCoords[region].lat + (Math.random() - 0.5) * 0.5,
                      lon: regionCoords[region].lon + (Math.random() - 0.5) * 0.5,
                      disease: 'Typhoid',
                      cases: typhoid,
                      risk: 'medium'
                  });
              }
          }
      })
      .on('end', () => {
          res.json({ success: true, hotspots: hotspots });
      })
      .on('error', (error) => {
          console.error("Error reading hotspot data:", error);
          res.status(500).json({ success: false, message: "Could not load hotspot data." });
      });
});


// Rule-based guidance function
function get_awareness_guidance(disease) {
    if(!disease) {
        return 'Thank you for your report. Please maintain good hygiene, boil drinking water, and consult a doctor for an accurate diagnosis.';
    }
    const guidance = {
        'cholera': 'Based on your symptoms, the model predicts a risk of Cholera. Please boil all drinking water, wash hands frequently, and cook food thoroughly.',
        'typhoid': 'The model suggests your symptoms align with Typhoid. It is crucial to get vaccinated, avoid raw foods, and only consume hot, freshly cooked meals.',
        'diarrhea': 'The model indicates this may be Diarrhea. Please stay hydrated with oral rehydration salts (ORS) and see a doctor if it persists.',
        'fungal infection': 'Your symptoms suggest a Fungal Infection. Please keep the affected area clean and dry, and consult a doctor for appropriate medication.',
        'allergy': 'Your symptoms are consistent with an Allergy. Try to identify and avoid the trigger. Over-the-counter antihistamines may help, but please see a doctor.',
        'default': 'Thank you for your report. Please maintain good hygiene, boil drinking water, and consult a doctor for an accurate diagnosis.'
    };
    // FIXED: Use bracket notation for javascript objects, not .get()
    return guidance[disease.toLowerCase()] || guidance['default'];
}


// --- CATCH-ALL for frontend routing ---
app.use((req, res) => {
  // CORRECTED: Point to the index.html inside the frontend folder
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});


app.listen(port, () => {
  console.log(`AquaIntel server running at http://localhost:${port}`);
});

