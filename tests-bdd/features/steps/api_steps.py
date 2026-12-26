import io
import os
import uuid

import requests
from behave import given, then, when
from PIL import Image

DEFAULT_PASSWORD = "correct-horse-1"


# ---- helpers -------------------------------------------------------------------------------
def call(context, method, path, token=None, **kwargs):
    headers = kwargs.pop("headers", {})
    if token:
        headers["Authorization"] = f"Bearer {token}"
    context.response = requests.request(method, context.base + path, headers=headers, timeout=180, **kwargs)
    return context.response


def token_of(context, name=None):
    return context.users[name or context.current]["token"]


def register(context, name, password):
    email = f"bdd-{uuid.uuid4().hex[:12]}@example.com"
    r = call(context, "POST", "/api/auth/register", json={"email": email, "password": password})
    assert r.status_code == 201, f"Registration failed: {r.status_code} {r.text}"
    context.users[name] = {"email": email, "password": password, "token": r.json()["access_token"]}
    context.current = name


def blank_png():
    buf = io.BytesIO()
    Image.new("RGB", (300, 300), (127, 127, 127)).save(buf, "PNG")
    return buf.getvalue()


def upload(context, filename, data, name=None):
    who = name or context.current
    r = call(context, "POST", "/api/analysis/image", token=token_of(context, who), files={"file": (filename, data)})
    context.responses.append(r)
    if r.status_code == 200:
        context.analyses.setdefault(who, []).append(r.json()["id"])
    return r


def history(context, name):
    r = call(context, "GET", "/api/analysis", token=token_of(context, name))
    assert r.status_code == 200, r.text
    return r.json()


# ---- givens --------------------------------------------------------------------------------
@given("the API is reachable")
def _(context):
    r = requests.get(f"{context.base}/health", timeout=15)
    assert r.status_code == 200, f"/health returned {r.status_code}: {r.text}"


@given('I have registered an account with password "{password}"')
def _(context, password):
    register(context, "me", password)


@given('a registered user named "{name}"')
def _(context, name):
    register(context, name, DEFAULT_PASSWORD)


@given("I am signed in as the administrator")
def _(context):
    r = call(context, "POST", "/api/auth/login", json={"email": context.admin_email, "password": context.admin_password})
    assert r.status_code == 200, f"Admin sign-in failed: {r.status_code}"
    context.users["admin"] = {"email": context.admin_email, "password": context.admin_password, "token": r.json()["access_token"]}
    context.current = "admin"


@given('"{name}" has an analysis in their history')
def _(context, name):
    r = upload(context, "blank.png", blank_png(), name)
    assert r.status_code == 200, f"Setup upload failed: {r.status_code} {r.text}"


# ---- whens: accounts -----------------------------------------------------------------------
@when('I register a new account with password "{password}"')
def _(context, password):
    call(context, "POST", "/api/auth/register", json={"email": f"bdd-{uuid.uuid4().hex[:12]}@example.com", "password": password})


@when("I register again with the same email")
def _(context):
    u = context.users[context.current]
    call(context, "POST", "/api/auth/register", json={"email": u["email"], "password": u["password"]})


@when('I sign in with password "{password}"')
def _(context, password):
    call(context, "POST", "/api/auth/login", json={"email": context.users[context.current]["email"], "password": password})


@when('I change my password from "{old}" to "{new}"')
def _(context, old, new):
    r = call(context, "POST", "/api/users/me/password", token=token_of(context),
             json={"current_password": old, "new_password": new})
    if r.status_code == 204:
        context.users[context.current]["password"] = new


@when("I request my profile")
def _(context):
    call(context, "GET", "/api/auth/me", token=token_of(context))


@when("I request my analysis history without signing in")
def _(context):
    call(context, "GET", "/api/analysis")


@when("I request the admin overview")
def _(context):
    call(context, "GET", "/api/admin/overview", token=token_of(context))


@when("I request the model status")
def _(context):
    call(context, "GET", "/api/model/status")


# ---- whens: uploads ------------------------------------------------------------------------
@when("I upload a blank image for analysis")
def _(context):
    upload(context, "blank.png", blank_png())


@when('I upload the text "{text}" named "{filename}" as an image')
def _(context, text, filename):
    upload(context, filename, text.encode())


@when('I upload an empty file named "{filename}" as an image')
def _(context, filename):
    upload(context, filename, b"")


@when('I upload a {mb:d} MB file named "{filename}" as an image')
def _(context, mb, filename):
    upload(context, filename, b"\0" * (mb * 1024 * 1024))


@when("I upload the test face image for analysis")
def _(context):
    with open(context.face_image, "rb") as fh:
        upload(context, os.path.basename(context.face_image), fh.read())


# ---- whens: ownership ----------------------------------------------------------------------
@when('"{name}" opens the report of "{owner}"')
def _(context, name, owner):
    call(context, "GET", f"/api/analysis/{context.analyses[owner][-1]}", token=token_of(context, name))


@when('"{name}" deletes the report of "{owner}"')
def _(context, name, owner):
    call(context, "DELETE", f"/api/analysis/{context.analyses[owner][-1]}", token=token_of(context, name))


# ---- thens ---------------------------------------------------------------------------------
@then("the response status is {code:d}")
def _(context, code):
    assert context.response.status_code == code, f"Expected {code}, got {context.response.status_code}: {context.response.text[:300]}"


@then("the response contains an access token")
def _(context):
    assert context.response.json().get("access_token"), "No access_token in response"


@then("the profile email is my account email")
def _(context):
    assert context.response.json()["email"] == context.users[context.current]["email"]


@then("the model status says whether it is ready")
def _(context):
    body = context.response.json()
    assert isinstance(body.get("ready"), bool) and body.get("state"), body


@then("the model reports a threshold between 0 and 1")
def _(context):
    t = context.response.json().get("threshold")
    assert t is not None and 0 < t < 1, f"threshold={t}"


@then('the error code is "{code}"')
def _(context, code):
    assert context.response.json()["detail"]["code"] == code, context.response.text


@then("my history is empty")
def _(context):
    assert history(context, context.current)["total"] == 0


@then('the verdict is "{verdict}"')
def _(context, verdict):
    assert context.response.json()["verdict"] == verdict, context.response.text[:300]


@then('the verdict is one of "{options}"')
def _(context, options):
    allowed = [o.strip() for o in options.split(",")]
    assert context.response.json()["verdict"] in allowed, context.response.json()["verdict"]


@then("no score is returned")
def _(context):
    assert context.response.json()["fake_probability"] is None


@then("the score is between 0 and 1")
def _(context):
    s = context.response.json()["fake_probability"]
    assert s is not None and 0.0 <= s <= 1.0, s


@then("at least one face was analysed")
def _(context):
    assert context.response.json()["faces_analyzed"] >= 1


@then("the analysis appears in my history")
def _(context):
    ids = [i["id"] for i in history(context, context.current)["items"]]
    assert context.analyses[context.current][-1] in ids


@then("I can open the saved report")
def _(context):
    r = call(context, "GET", f"/api/analysis/{context.analyses[context.current][-1]}", token=token_of(context))
    assert r.status_code == 200 and "result" in r.json()


@then("both scores are equal")
def _(context):
    scores = [r.json()["fake_probability"] for r in context.responses[-2:]]
    assert len(scores) == 2 and abs(scores[0] - scores[1]) < 1e-6, scores


@then('"{name}" can still open her own report')
def _(context, name):
    r = call(context, "GET", f"/api/analysis/{context.analyses[name][-1]}", token=token_of(context, name))
    assert r.status_code == 200, r.text


@then('"{name}" has {n:d} analysis in their history list')
@then('"{name}" has {n:d} analyses in their history list')
def _(context, name, n):
    assert history(context, name)["total"] == n
