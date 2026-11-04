## Verify safe OpenAI diagnostics and fallback behavior.

import unittest
from unittest.mock import Mock, patch

from backend.market.ai_take import ai_market_take, local_market_take
from backend.openai_client import classify_openai_error, openai_error_message


class OpenAIReliabilityTests(unittest.TestCase):
    ## Keep the local fallback usable even when every upstream context source failed.
    def test_market_take_fallback_accepts_empty_context(self):
        take = local_market_take({})

        self.assertEqual(take["review_source"], "local_fallback")
        self.assertEqual(take["market_mood"], "Mixed")
        self.assertEqual(take["csp_stance"], "Wait")

    ## Avoid fabricated trend rankings when only the news feed is available.
    def test_market_take_fallback_handles_news_without_trends(self):
        take = local_market_take({"news": [{"headline": "Current headline"}]})

        self.assertIn("trend rows are not", take["reasoned_take"])
        self.assertNotIn("Recent strength includes ,", take["reasoned_take"])

    ## Translate provider status codes into safe diagnostics instead of exposing response details.
    def test_openai_error_classification_uses_status(self):
        error = RuntimeError("provider detail that should not reach the UI")
        error.status_code = 429

        self.assertEqual(classify_openai_error(error), "rate_limited")

    ## Report a timeout code and return local reasoning when the provider call fails.
    @patch("backend.market.ai_take.get_openai_client")
    def test_market_take_timeout_uses_local_fallback(self, get_client):
        client = Mock()
        client.responses.create.side_effect = TimeoutError("slow provider")
        get_client.return_value = client

        take = ai_market_take({"trends": [], "news": []})

        self.assertEqual(take["review_source"], "local_fallback")
        self.assertEqual(take["ai_error_code"], "timeout")
        self.assertIn("timeout", take["reasoned_take"])


if __name__ == "__main__":
    unittest.main()


class QuotaExhaustionTests(unittest.TestCase):
    ## An exhausted credit balance is not a rate limit, though both arrive as 429.
    ##
    ## HELIOS reported "OpenAI temporarily rate-limited the request" for a day while the
    ## account simply had no credits. Nothing about that was temporary, and the wording
    ## sent the operator looking for traffic they had not generated.
    def test_an_exhausted_balance_is_told_apart_from_a_rate_limit(self):
        quota = _OpenAIError(body={"type": "insufficient_quota", "code": "credit_balance_exhausted"})
        throttle = _OpenAIError(body={"type": "rate_limit_exceeded", "code": "rate_limit_exceeded"})

        self.assertEqual(classify_openai_error(quota), "quota_exhausted")
        self.assertEqual(classify_openai_error(throttle), "rate_limited")

    ## The attributes the SDK exposes directly are read as well as the response body.
    def test_the_sdk_attributes_are_also_understood(self):
        error = _OpenAIError(code="credit_balance_exhausted")

        self.assertEqual(classify_openai_error(error), "quota_exhausted")

    ## The message has to say what to do, since nothing resolves this except adding credits.
    def test_the_message_names_the_remedy(self):
        message = openai_error_message("quota_exhausted")

        self.assertIn("credits", message.lower())
        self.assertNotIn("temporarily", message.lower())


class _OpenAIError(Exception):
    status_code = 429

    def __init__(self, **fields):
        super().__init__("429")
        for name, value in fields.items():
            setattr(self, name, value)
