Feature: History and privacy
  Each person only ever sees and controls their own analyses.

  Background:
    Given the API is reachable
    And a registered user named "alice"
    And a registered user named "bob"

  @needs_model
  Scenario: Users cannot open each other's reports
    Given "alice" has an analysis in their history
    When "bob" opens the report of "alice"
    Then the response status is 404

  @needs_model
  Scenario: Users cannot delete each other's reports
    Given "alice" has an analysis in their history
    When "bob" deletes the report of "alice"
    Then the response status is 404
    And "alice" can still open her own report

  @needs_model
  Scenario: History only lists the signed-in user's analyses
    Given "alice" has an analysis in their history
    Then "alice" has 1 analysis in their history list
    And "bob" has 0 analyses in their history list

  @needs_model
  Scenario: Deleting your own analysis removes it
    Given "alice" has an analysis in their history
    When "alice" deletes the report of "alice"
    Then the response status is 204
    When "alice" opens the report of "alice"
    Then the response status is 404
