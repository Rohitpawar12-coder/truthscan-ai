Feature: Model availability
  The platform must never invent results. Without a trained model it refuses to analyse.

  Background:
    Given the API is reachable

  Scenario: The model status is public and states whether the model is ready
    When I request the model status
    Then the response status is 200
    And the model status says whether it is ready

  @no_model
  Scenario: Analysis is refused while no trained model is installed
    Given I have registered an account with password "correct-horse-1"
    When I upload a blank image for analysis
    Then the response status is 503
    And the error code is "MODEL_NOT_READY"
    And my history is empty

  @needs_model
  Scenario: A loaded model reports a usable decision threshold
    When I request the model status
    Then the model reports a threshold between 0 and 1
