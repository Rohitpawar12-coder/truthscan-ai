Feature: Image analysis
  Uploaded images are validated, scored by the model, and saved to the user's history.

  Background:
    Given the API is reachable
    And I have registered an account with password "correct-horse-1"

  @needs_model
  Scenario: An image without a face is reported as having no face
    When I upload a blank image for analysis
    Then the response status is 200
    And the verdict is "no_face_detected"
    And no score is returned
    And the analysis appears in my history

  @needs_model
  Scenario: A file with an unsupported extension is rejected
    When I upload the text "hello" named "notes.txt" as an image
    Then the response status is 415

  @needs_model
  Scenario: A file named like an image but not an image is rejected
    When I upload the text "this is not a picture" named "fake.png" as an image
    Then the response status is 422

  @needs_model
  Scenario: An empty file is rejected
    When I upload an empty file named "empty.png" as an image
    Then the response status is 422

  @needs_model
  Scenario: A file over the size limit is rejected
    When I upload a 11 MB file named "huge.png" as an image
    Then the response status is 413

  @needs_face_image
  Scenario: A photo with a face gets a score and a verdict
    When I upload the test face image for analysis
    Then the response status is 200
    And the verdict is one of "real, fake, inconclusive"
    And the score is between 0 and 1
    And at least one face was analysed
    And I can open the saved report

  @needs_face_image
  Scenario: Scoring the same photo twice gives the same score
    When I upload the test face image for analysis
    And I upload the test face image for analysis
    Then both scores are equal
