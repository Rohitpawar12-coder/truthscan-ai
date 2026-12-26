# TRUTHSCAN AI: Cucumber-style (Gherkin / behave) tests

Black-box tests that talk to the running API over HTTP. Scenarios are tagged so they skip themselves
when their precondition is missing, and the run prints why.

| Tag | Runs when |
|---|---|
| (none) | always |
| `@no_model` | the API has no trained model (checks the explicit refusal) |
| `@needs_model` | a trained model is loaded |
| `@needs_face_image` | a model is loaded AND `TEST_FACE_IMAGE` points to a photo with a clear frontal face |
| `@admin` | `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set |

## Run
    pip install -r requirements.txt
    behave                                   # against http://localhost:8000
    behave --junit --junit-directory reports # also writes JUnit XML

Environment variables (optional): `BASE_URL`, `TEST_FACE_IMAGE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

Each run registers throw-away users named `bdd-<random>@example.com` and, for some scenarios, saves analyses
to their history. Use a development database, or disable/delete those users afterwards.
