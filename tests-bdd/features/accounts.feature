Feature: Accounts and sign-in
  People need an account before they can analyse anything, and their credentials must be handled safely.

  Background:
    Given the API is reachable

  Scenario: A new user can register
    When I register a new account with password "correct-horse-1"
    Then the response status is 201
    And the response contains an access token

  Scenario: Registering the same email twice is rejected
    Given I have registered an account with password "correct-horse-1"
    When I register again with the same email
    Then the response status is 409

  Scenario: Short passwords are rejected
    When I register a new account with password "short"
    Then the response status is 422

  Scenario: A registered user can sign in
    Given I have registered an account with password "correct-horse-1"
    When I sign in with password "correct-horse-1"
    Then the response status is 200
    And the response contains an access token

  Scenario: A wrong password is rejected
    Given I have registered an account with password "correct-horse-1"
    When I sign in with password "not-the-password"
    Then the response status is 401

  Scenario: Protected data needs a sign-in
    When I request my analysis history without signing in
    Then the response status is 401

  Scenario: A signed-in user can read their own profile
    Given I have registered an account with password "correct-horse-1"
    When I request my profile
    Then the response status is 200
    And the profile email is my account email

  Scenario: Changing the password retires the old one
    Given I have registered an account with password "correct-horse-1"
    When I change my password from "correct-horse-1" to "even-better-horse-2"
    Then the response status is 204
    When I sign in with password "correct-horse-1"
    Then the response status is 401
    When I sign in with password "even-better-horse-2"
    Then the response status is 200

  Scenario: Ordinary users cannot use admin pages
    Given I have registered an account with password "correct-horse-1"
    When I request the admin overview
    Then the response status is 403

  @admin
  Scenario: An administrator can see the platform overview
    Given I am signed in as the administrator
    When I request the admin overview
    Then the response status is 200
