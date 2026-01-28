# ai_ml.py (fixed)
import os
import pandas as pd
import sys
import json
from sklearn.model_selection import train_test_split
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score
import joblib

# --- 1. SETUP FOLDERS AND PATHS ---
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DATA_PATH = os.path.join(SCRIPT_DIR, 'data', 'raw')
PROCESSED_DATA_PATH = os.path.join(SCRIPT_DIR, 'data', 'processed')
MODELS_PATH = os.path.join(SCRIPT_DIR, 'data', 'models')

def setup_directories():
    os.makedirs(PROCESSED_DATA_PATH, exist_ok=True)
    os.makedirs(MODELS_PATH, exist_ok=True)
    print("Data and model directories are ready.")

# --- 2. TRAINING FUNCTIONS ---
def train_symptom_model():
    print("\n--- Training Symptom Prediction Model ---")
    try:
        df = pd.read_csv(os.path.join(RAW_DATA_PATH, 'Disease Symptom Prediction dataset.csv'))
        print("Loaded raw symptom data.")
    except FileNotFoundError:
        print(json.dumps({'error': f"'Disease Symptom Prediction dataset.csv' not found in {RAW_DATA_PATH}"}))
        return

    symptom_cols = [f'Symptom_{i}' for i in range(1, 18)]
    df['symptom_text'] = df[symptom_cols].apply(lambda x: ' '.join(x.dropna().astype(str)), axis=1)
    df['symptom_text'] = df['symptom_text'].str.replace('_', ' ').str.lower()
    df.rename(columns={'Disease': 'disease_label'}, inplace=True)
    processed_df = df[['symptom_text', 'disease_label']].dropna().copy()

    X_train, X_test, y_train, y_test = train_test_split(
        processed_df['symptom_text'], processed_df['disease_label'],
        test_size=0.2, random_state=42
    )

    vectorizer = TfidfVectorizer()
    X_train_tfidf = vectorizer.fit_transform(X_train)
    X_test_tfidf = vectorizer.transform(X_test)
    model = MultinomialNB()
    model.fit(X_train_tfidf, y_train)
    y_pred = model.predict(X_test_tfidf)
    print(f"Symptom model accuracy: {accuracy_score(y_test, y_pred):.2f}")

    joblib.dump(model, os.path.join(MODELS_PATH, 'symptom_classifier.pkl'))
    joblib.dump(vectorizer, os.path.join(MODELS_PATH, 'symptom_vectorizer.pkl'))
    print("Symptom prediction model and vectorizer saved.")

def train_water_quality_model():
    print("\n--- Training Water Quality Prediction Model ---")
    try:
        df = pd.read_csv(os.path.join(RAW_DATA_PATH, 'water_potability.csv'))
        print("Loaded raw water potability data.")
    except FileNotFoundError:
        print(json.dumps({'error': f"'water_potability.csv' not found in {RAW_DATA_PATH}"}))
        return

    df.fillna(df.mean(numeric_only=True), inplace=True)
    if 'Potability' not in df.columns:
        print(json.dumps({'error': "'Potability' column not found in water_potability.csv"}))
        return

    X = df.drop('Potability', axis=1)
    y = df['Potability']
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    model = RandomForestClassifier(n_estimators=100, random_state=42)
    model.fit(X_train, y_train)
    y_pred = model.predict(X_test)
    print(f"Water quality model accuracy: {accuracy_score(y_test, y_pred):.2f}")
    joblib.dump(model, os.path.join(MODELS_PATH, 'water_quality_model.pkl'))
    print("Water quality model saved.")

def train_fake_news_model():
    print("\n--- Training Fake News Filter Model ---")
    try:
        df = pd.read_csv(os.path.join(RAW_DATA_PATH, 'fake_news_dataset.csv'))
        print("Loaded raw fake news data.")
    except FileNotFoundError:
        print(json.dumps({'error': f"'fake_news_dataset.csv' not found in {RAW_DATA_PATH}"}))
        return

    if not {'text','label'}.issubset(df.columns):
        print(json.dumps({'error': "'text' or 'label' columns missing in fake_news_dataset.csv"}))
        return

    df = df[['text', 'label']].dropna()
    df['text'] = df['text'].str.lower()

    X_train, X_test, y_train, y_test = train_test_split(df['text'], df['label'], test_size=0.2, random_state=42)
    vectorizer = TfidfVectorizer(stop_words='english', max_df=0.7)
    X_train_tfidf = vectorizer.fit_transform(X_train)
    X_test_tfidf = vectorizer.transform(X_test)

    model = MultinomialNB()
    model.fit(X_train_tfidf, y_train)

    y_pred = model.predict(X_test_tfidf)
    print(f"Fake news model accuracy: {accuracy_score(y_test, y_pred):.2f}")

    joblib.dump(model, os.path.join(MODELS_PATH, 'fake_news_model.pkl'))
    joblib.dump(vectorizer, os.path.join(MODELS_PATH, 'fake_news_vectorizer.pkl'))
    print("Fake news model and vectorizer saved.")

# --- 3. PREDICTION FUNCTIONS ---
def predict_symptoms(symptom_text):
    try:
        model = joblib.load(os.path.join(MODELS_PATH, 'symptom_classifier.pkl'))
        vectorizer = joblib.load(os.path.join(MODELS_PATH, 'symptom_vectorizer.pkl'))
        processed_text = str(symptom_text).lower().replace('_', ' ')
        text_vectorized = vectorizer.transform([processed_text])
        prediction = model.predict(text_vectorized)
        print(json.dumps({'prediction': str(prediction[0])}))
    except Exception as e:
        print(json.dumps({'error': str(e)}))

def predict_water_quality(features):
    try:
        model = joblib.load(os.path.join(MODELS_PATH, 'water_quality_model.pkl'))
        # features may be a JSON string or a dict-like string. Normalize:
        if isinstance(features, str):
            try:
                parsed = json.loads(features)
            except Exception:
                # fallback: treat as JSON string with orient='split' (server sends that)
                parsed = json.loads(features)
        else:
            parsed = features

        # If server passed the split-format (columns + data)
        if isinstance(parsed, dict) and 'columns' in parsed and 'data' in parsed:
            df = pd.DataFrame(parsed['data'], columns=parsed['columns'])
        else:
            # Try to create dataframe directly
            df = pd.DataFrame(parsed)

        prediction = model.predict(df)
        print(json.dumps({'potability': int(prediction[0])}))
    except Exception as e:
        print(json.dumps({'error': str(e)}))

def predict_fake_news(news_text):
    try:
        model = joblib.load(os.path.join(MODELS_PATH, 'fake_news_model.pkl'))
        vectorizer = joblib.load(os.path.join(MODELS_PATH, 'fake_news_vectorizer.pkl'))
        processed_text = str(news_text).lower()
        text_vectorized = vectorizer.transform([processed_text])
        prediction = model.predict(text_vectorized)
        print(json.dumps({'label': str(prediction[0])}))
    except Exception as e:
        print(json.dumps({'error': str(e)}))

# --- 4. MAIN EXECUTION BLOCK ---
if __name__ == "__main__":
    if len(sys.argv) > 1:
        command = sys.argv[1]

        try:
            if command == 'predict_symptom' and len(sys.argv) > 2:
                symptom_data = sys.argv[2]
                predict_symptoms(symptom_data)

            elif command == 'predict_water_quality' and len(sys.argv) > 2:
                feature_data = sys.argv[2]
                predict_water_quality(feature_data)

            elif command == 'predict_fake_news' and len(sys.argv) > 2:
                text_data = sys.argv[2]
                predict_fake_news(text_data)
            else:
                print(json.dumps({'error': 'Unknown command or missing arguments.'}))
        except Exception as e:
            print(json.dumps({'error': str(e)}))
    else:
        # If no args, run training
        setup_directories()
        train_symptom_model()
        train_water_quality_model()
        train_fake_news_model()
        print(json.dumps({'status': 'training_complete'}))
