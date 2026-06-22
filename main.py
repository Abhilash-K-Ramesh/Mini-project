from flask import Flask, render_template, request, redirect, session, url_for, jsonify, flash,Response
import requests
import json
import bcrypt
import firebase_admin
from firebase_admin import credentials, auth
import os
from firebase_config import db  
from firebase_admin import firestore
import speech_recognition as sr
import datetime
#from firebase_config import firebase

app = Flask(__name__)
app.secret_key = 'your_secret_key'

firebase_config = os.getenv('FIREBASE_CONFIG')

if firebase_config:
    cred_dict = json.loads(firebase_config)
    cred = credentials.Certificate(cred_dict)
else:
    cred = credentials.Certificate('serviceAccountKey.json')  # fallback if running locally

# Initialize Firebase Admin SDK
if not firebase_admin._apps:
    cred = credentials.Certificate("serviceAccountKey.json")
    firebase_admin.initialize_app(cred)
db=firestore.client()

@app.route('/')
def home():
    text = request.args.get('text', '')
    return render_template('home.html',text=text)



@app.route('/login', methods=['GET', 'POST'])
def login():
    #print("Login page opened!")
    if request.method == 'POST':
        email = request.form['email']
        password = request.form['password']
        #print(f"Trying to log in user with email: {email}")
        try:
            # Search Firestore for user with matching email
            users_ref = db.collection('users')
            query = users_ref.where('email', '==', email).stream()

            user_doc = None
            for doc in query:
                user_doc = doc
                break

            if not user_doc:
                #print("Login failed - User not found")
                flash("User not found. Please sign up first.", "error")
                return redirect(url_for('login'))

            user_data = user_doc.to_dict()
            #print(f"User found in Firestore: {user_data['username']}")
            # Check hashed password
            if bcrypt.checkpw(password.encode('utf-8'), user_data['password'].encode('utf-8')):
                session['user_id'] = user_doc.id  # You already have this
                session['username'] = user_data['username']  # Store username
                session['email'] = user_data['email']  # Store email (optional, but useful)

                return redirect(url_for('home'))
            else:
                flash("Login failed: Incorrect password", "error")
                return redirect(url_for('login'))
        except Exception as e:
            return f"Error: {str(e)}"
    return render_template('login.html')




@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        username = request.form['username']
        email = request.form['email']
        password = request.form['password']

        hashed_password = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt())

        try:
            # Create user in Firebase Authentication
            user = auth.create_user(
                email=email,
                password=password,
                display_name=username
            )
            print(f"User Created: {user.uid}")

            # Save user data into Firestore 'users' collection
            user_data = {
                "username": username,
                "email": email,
                "password": hashed_password.decode('utf-8'),
                "createdAt": firestore.SERVER_TIMESTAMP
            }

            # Write to Firestore
            db.collection('users').document(user.uid).set(user_data)
            print(f"User data written to Firestore for UID: {user.uid}")

            return redirect('/login')  # Important to have return here

        except Exception as e:
            print(f"Error during signup: {e}")
            return f"Error creating user: {str(e)}"  # Important: this ensures you always return something

    # This is important too - if it's a GET request (form not submitted yet), show signup page
    return render_template('signup.html')


@app.route('/logout')
def logout():
    session.clear()
    return redirect('/')

@app.route('/feedback')
def feedback():
    return render_template('feedback.html')

@app.route("/submit_feedback", methods=["POST"])
def submit_feedback():
    if 'user_id' not in session:
        return jsonify({"success": False, "message": "User not logged in"}), 401

    try:
        data = request.get_json() if request.is_json else request.form

        if not data or "rating" not in data or "feedback" not in data:
            return jsonify({"success": False, "message": "Missing rating or feedback"}), 400

        user_id = session['user_id']  # Get logged-in user's ID

        feedback_entry = {
            "rating": data["rating"],
            "feedback": data["feedback"],
            "timestamp": firestore.SERVER_TIMESTAMP
        }

        # Store feedback under the logged-in user's document
        db.collection("users").document(user_id).collection("feedback").add(feedback_entry)

        return jsonify({"success": True, "message": "Feedback submitted!"})

    except Exception as e:
        return jsonify({"success": False, "message": str(e)}), 500




    
@app.route('/test-firebase')
def test_firebase():
    try:
        from firebase_admin import firestore

        db = firestore.client()

        # Write a test document to Firestore
        test_data = {
            "status": "working",
            "timestamp": "2025-03-01"
        }
        db.collection("test").document("connection_test").set(test_data)

        # Read it back to verify
        doc = db.collection("test").document("connection_test").get()
        if doc.exists:
            return jsonify({"success": True, "data": doc.to_dict()})
        else:
            return jsonify({"success": False, "error": "Document not found"})

    except Exception as e:
        return jsonify({"success": False, "error": str(e)})

@app.route('/dashboard')
def dashboard():
    if 'user_id' not in session:
        return redirect('/login')
    return render_template('home.html')

@app.route('/save-history', methods=['POST'])
def save_history():
    if 'user_id' not in session:
        return jsonify({'success': False, 'error': 'User not logged in'})

    data = request.json
    text = data.get('text', '')

    if not text.strip():
        return jsonify({'success': False, 'error': 'Text is empty'})

    try:
        user_id = session['user_id']

        # Add history entry to Firestore under the user’s document
        history_entry = {
            'text': text,
            'timestamp': firestore.SERVER_TIMESTAMP
        }

        db.collection('users').document(user_id).collection('history').add(history_entry)

        return jsonify({'success': True})

    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/history')
def history():
    if 'user_id' not in session:
        return redirect('/login')

    user_id = session['user_id']
    history_ref = db.collection('users').document(user_id).collection('history').order_by('timestamp', direction=firestore.Query.DESCENDING)
    history_docs = history_ref.stream()

    history_list = []
    for doc in history_docs:
        history_list.append(doc.to_dict())

    return render_template('history.html', history=history_list)


if __name__ == '__main__':
    app.run(debug=True)
