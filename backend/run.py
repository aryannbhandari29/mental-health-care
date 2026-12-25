"""Entry point for running the Mental Health Care Flask backend."""

from app import create_app


def main() -> None:
    """Instantiate the Flask app and start the development server."""
    app = create_app()
    app.run(
        host=app.config["HOST"],
        port=app.config["PORT"],
        debug=app.config["DEBUG"],
    )


if __name__ == "__main__":
    main()
