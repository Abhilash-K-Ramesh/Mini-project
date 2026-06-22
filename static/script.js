console.log("script.js is loaded");


// Function to toggle the menu on smaller screens
function toggleMenu() {
    const navbar = document.querySelector('.navbar');
    navbar.classList.toggle('show');
}

// Function to convert text to SiGML and send it to JASigning
function playText() {
    console.log("Play button clicked"); // Log button click

    const textBox = document.querySelector('.text-box');
    const text = textBox.value.trim();

    if (text === "") {
        alert("Please enter some text to play.");
        return;
    }

    // First, save the text to Firestore
    saveToHistory(text)
        .then(() => {
            console.log("Text successfully saved to Firestore. Now converting to SiGML.");

            // Proceed to SiGML conversion after saving
            return fetch('/convert', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: text })
            });
        })
        .then(response => response.json())
        .then(sigmlContents => {
            console.log("Received SiGML contents from server:", sigmlContents);

            const sigmlContentInput = document.getElementById('sigml-content');
            if (sigmlContents.length > 0) {
                const sigmlText = sigmlContents[0];
                sigmlContentInput.value = sigmlText;

                // Send SiGML text to JASigning
                const jasigningFrame = document.getElementById('jasigning-frame');
                console.log("Sending SiGML text to iframe:", sigmlText);
                jasigningFrame.contentWindow.postMessage({ type: 'sigml', sigmlText: sigmlText }, '*');
            } else {
                alert("No SiGML files found for the entered text.");
            }
        })
        .catch(error => console.error("Error:", error));
}



// Listen for messages from the iframe
window.addEventListener('message', function(event) {
    if (event.data && event.data.type === 'sigml') {
        const sigmlTextarea = document.querySelector('.txtaSiGMLText.av0');
        if (sigmlTextarea) {
            sigmlTextarea.value = event.data.sigmlText;
        }
    }
});


// Function to clear the text box in the home page
function clearText() {
    const textBox = document.querySelector('.text-box');
    textBox.value = "";
    console.log("Text box cleared.");
}

// Function to start speech recognition
function startSpeechRecognition() {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        alert("Your browser does not support speech recognition.");
        return;
    }

    navigator.mediaDevices.getUserMedia({ audio: true })
        .then(() => {
            const textBox = document.querySelector('.text-box');
            const recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
            
            recognition.onstart = function() {
                console.log("Speech recognition started. Speak now.");
            };

            recognition.onresult = function(event) {
                const transcript = event.results[0][0].transcript;
                textBox.value = transcript; // Display recognized text in the text box
                console.log("Recognized text:", transcript);
            };

            recognition.onerror = function(event) {
                console.error("Speech recognition error:", event.error);
            };

            recognition.onspeechend = function() {
                recognition.stop();
                console.log("Speech recognition stopped.");
            };

            recognition.start();
        })
        .catch(err => alert("Microphone access denied. Please enable it in your browser settings."));
}


// Function to handle navigation
function navigateTo(page) {
    if (page === "home") {
        window.location.href = "/";
    } else if (page === "feedback") {
        window.location.href = "/feedback";
    } else if (page === "dictionary") {
        window.location.href = "https://www.dictionary.com";
    }
}

// Function to handle the rating system in the feedback page
let selectedRating = null; // ✅ Declare once globally

function rate(value) {
    const stars = document.querySelectorAll('.star-rating .star');
    const ratingText = document.getElementById('ratingText');

    stars.forEach((star, index) => {
       if (index < value) {
            star.classList.add('selected');
        } else {
            star.classList.remove('selected');
        }
    });

    selectedRating = value; // Store the selected rating
    ratingText.textContent = `You rated: ${value} star(s)`;
    console.log(`Rating submitted: ${value}`);
}

// Function to submit feedback in the feedback page
function submitFeedback() {
    console.log("Submitting feedback...");

    const feedbackText = document.getElementById("feedback").value;
    
    if (!selectedRating || !feedbackText.trim()) {
        alert("Please provide a rating and feedback.");
        console.log("Missing rating or feedback!");
        return;
    }

    // Retrieve logged-in user's ID from localStorage (or session)
    const userId = localStorage.getItem("userId"); // Ensure this is set on login

    if (!userId) {
        alert("User not logged in!");
        return;
    }

    fetch(`/submit_feedback/${userId}`, {  // Send feedback under this user ID
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            rating: selectedRating,
            feedback: feedbackText.trim()
        })
    })
    .then(response => response.json())
    .then(data => {
        console.log("Server response:", data);

        if (data.success) {
            document.getElementById("thankYouMessage").style.display = "block";
            document.getElementById("feedback").value = ""; // Clear input
        } else {
            alert("Error: " + data.message);
        }
    })
    .catch(error => console.error("Error in feedback submission:", error));
}



document.querySelectorAll(".star").forEach(star => {
    star.addEventListener("click", function () {
        selectedRating = this.getAttribute("data-value"); // Update rating on click
        document.querySelectorAll(".star").forEach(s => s.classList.remove("selected"));
        this.classList.add("selected");
        console.log(`Star clicked: ${selectedRating}`);
    });
});



// Add event listeners to navigation links
document.addEventListener('DOMContentLoaded', function () {
    const homeLink = document.querySelector('.navbar a[href="/"]');
    const feedbackLink = document.querySelector('.navbar a[href="/feedback"]');
    const dictionaryLink = document.querySelector('.navbar a[href="https://www.dictionary.com"]');

    if (homeLink) {
        homeLink.addEventListener('click', function (e) {
            e.preventDefault();
            navigateTo("home");
        });
    }

    if (feedbackLink) {
        feedbackLink.addEventListener('click', function (e) {
            e.preventDefault();
            navigateTo("feedback");
        });
    }

    if (dictionaryLink) {
        dictionaryLink.addEventListener('click', function (e) {
            e.preventDefault();
            navigateTo("dictionary");
        });
    }
});
const someElement = document.querySelector('.your-class-or-id');
console.log(someElement); // Check if it's null
someElement.addEventListener("click", function() {
    console.log("Clicked!");
});

document.getElementById("start-recording").addEventListener("click", function() {
    fetch('/recognize_speech', { method: 'POST' })
    .then(response => response.json())
    .then(data => {
        if (data.error) {
            alert("Error: " + data.error);
        } else {
            document.getElementById("recognized-text").innerText = data.text;
        }
    })
    .catch(error => console.error("Error in speech recognition:", error));
});



function saveToHistory(text) {
    console.log("Attempting to save to history:", text); // Debugging log

    return fetch('/save-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text })
    })
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            console.log("✅ Text saved to Firestore successfully.");
        } else {
            console.error("❌ Failed to save text to Firestore:", data.error);
            alert("Error saving history: " + data.error);
        }
    })
    .catch(error => {
        console.error("❌ Network error:", error);
        alert("An error occurred while saving text to history.");
    });
}
