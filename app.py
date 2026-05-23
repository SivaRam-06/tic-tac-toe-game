"""
Tic Tac Toe — Flask backend
Serves the game page and static assets (CSS, JS, images).
Game logic runs entirely in the browser via JavaScript.
"""

from datetime import datetime

from flask import Flask, render_template

# Create Flask application instance
app = Flask(__name__)


@app.route("/")
def index():
    """Serve the main game page."""
    return render_template("index.html", current_year=datetime.now().year)


if __name__ == "__main__":
    # Run development server (disable debug in production)
    app.run(debug=True, host="127.0.0.1", port=5000)
