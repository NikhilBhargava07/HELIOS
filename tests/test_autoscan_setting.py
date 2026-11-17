## Verify the three scheduled scans a day only run for an account that asked for them.
##
## A scan costs money on every run whether or not anybody reads it, so scanning is
## opt-in and stays off until the account turns it on. These tests pin the parts that
## would quietly cost money if they broke: the scheduler's filter, the default on a new
## account, the default surviving a key reconnect, and outcome tracking staying on for
## everyone, because holding positions without hunting for new ones is a legitimate way
## to use HELIOS and those positions still need following.

import json
import os
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from backend.users.auth import AuthenticatedUser
from backend.users.profiles import (
    list_connected_broker_user_ids,
    public_profile,
    save_broker_profile,
    set_autoscan_enabled,
)


## Registry rows as the scheduler sees them, including one written before the setting existed.
REGISTRY_ROWS = [
    {"user_id": "opted-in", "broker": "alpaca", "autoscan_enabled": True},
    {"user_id": "opted-out", "broker": "alpaca", "autoscan_enabled": False},
    {"user_id": "predates-setting", "broker": "alpaca"},
]


class RegistryFilterTests(unittest.TestCase):

    ## Only the account that turned scanning on is handed to the scheduler.
    @patch("backend.users.profiles.query_items", return_value=REGISTRY_ROWS)
    def test_autoscan_only_returns_opted_in_accounts(self, query_items):
        self.assertEqual(
            list_connected_broker_user_ids(autoscan_only=True),
            ["opted-in"],
        )

    ## A row written before the setting existed counts as off, never as on.
    @patch("backend.users.profiles.query_items", return_value=REGISTRY_ROWS)
    def test_missing_setting_counts_as_off(self, query_items):
        self.assertNotIn("predates-setting", list_connected_broker_user_ids(autoscan_only=True))

    ## Without the filter every connected account comes back, so outcome tracking is untouched.
    @patch("backend.users.profiles.query_items", return_value=REGISTRY_ROWS)
    def test_unfiltered_list_still_returns_everyone(self, query_items):
        self.assertEqual(
            list_connected_broker_user_ids(),
            ["opted-in", "opted-out", "predates-setting"],
        )


class ProfileDefaultTests(unittest.TestCase):

    def setUp(self):
        self.user = AuthenticatedUser(user_id="user-1", email="a@b.test", name="A")

    ## Connecting a broker for the first time does not start scanning.
    @patch("backend.users.profiles.save_broker_secret", return_value="ref")
    @patch("backend.users.profiles.put_items")
    @patch("backend.users.profiles.get_item", return_value=None)
    def test_new_account_defaults_to_off(self, get_item, put_items, save_secret):
        profile = save_broker_profile(
            user=self.user, broker="alpaca",
            broker_api_key="key", broker_secret_key="secret",
        )

        self.assertIs(profile["autoscan_enabled"], False)
        written_profile, registry_row = put_items.call_args.args[0]
        self.assertIs(written_profile["autoscan_enabled"], False)
        self.assertIs(registry_row["autoscan_enabled"], False)

    ## Reconnecting keys keeps the choice the account already made.
    @patch("backend.users.profiles.save_broker_secret", return_value="ref")
    @patch("backend.users.profiles.put_items")
    @patch("backend.users.profiles.get_item")
    def test_reconnecting_keys_preserves_the_choice(self, get_item, put_items, save_secret):
        get_item.return_value = {
            "user_id": "user-1", "created_at": "2026-01-01T00:00:00+00:00",
            "autoscan_enabled": True,
        }

        profile = save_broker_profile(
            user=self.user, broker="alpaca",
            broker_api_key="key2", broker_secret_key="secret2",
        )

        self.assertIs(profile["autoscan_enabled"], True)
        _, registry_row = put_items.call_args.args[0]
        self.assertIs(registry_row["autoscan_enabled"], True)

    ## The page is told the setting, so the switch can show the stored state.
    def test_public_profile_exposes_the_setting(self):
        self.assertIs(
            public_profile({
                "user_id": "u", "email": "a@b.test",
                "broker": "alpaca", "broker_secret_ref": "ref",
                "autoscan_enabled": True,
            })["autoscan_enabled"],
            True,
        )

    ## An account that never set it reads as off rather than missing.
    def test_public_profile_defaults_to_off(self):
        self.assertIs(
            public_profile({"user_id": "u", "email": "a@b.test"})["autoscan_enabled"],
            False,
        )


class SetAutoscanTests(unittest.TestCase):

    ## Turning it on writes the same value to the profile the page reads and the row the scheduler reads.
    @patch("backend.users.profiles.put_items")
    @patch("backend.users.profiles.get_item")
    def test_both_records_move_together(self, get_item, put_items):
        get_item.return_value = {
            "pk": "USER_PROFILE#user-1", "sk": "PROFILE",
            "user_id": "user-1", "broker": "alpaca", "autoscan_enabled": False,
        }

        updated = set_autoscan_enabled("user-1", True)

        self.assertIs(updated["autoscan_enabled"], True)
        profile_row, registry_row = put_items.call_args.args[0]
        self.assertIs(profile_row["autoscan_enabled"], True)
        self.assertIs(registry_row["autoscan_enabled"], True)
        self.assertEqual(registry_row["sk"], "USER#user-1")

    ## An account with no profile cannot turn scanning on.
    @patch("backend.users.profiles.put_items")
    @patch("backend.users.profiles.get_item", return_value=None)
    def test_missing_profile_is_rejected(self, get_item, put_items):
        self.assertIsNone(set_autoscan_enabled("nobody", True))
        put_items.assert_not_called()


class DispatchTests(unittest.TestCase):

    ## The scan fan-out asks only for accounts that opted in.
    @patch.dict(os.environ, {"AWS_LAMBDA_FUNCTION_NAME": "helios-api"})
    @patch("backend.strategy.triage_jobs.list_connected_broker_user_ids", return_value=["opted-in"])
    def test_scan_dispatch_filters_on_the_setting(self, list_user_ids):
        from backend.strategy import triage_jobs

        lambda_client = Mock()
        lambda_client.invoke.return_value = {"StatusCode": 202}
        with patch.dict("sys.modules", {"boto3": SimpleNamespace(client=Mock(return_value=lambda_client))}):
            result = triage_jobs.dispatch_scheduled_triage("open")

        list_user_ids.assert_called_once_with(autoscan_only=True)
        self.assertEqual(result["users_dispatched"], 1)
        payload = json.loads(lambda_client.invoke.call_args.kwargs["Payload"])
        self.assertEqual(payload["user_id"], "opted-in")

    ## Outcome observation still reaches every connected account, scanning off or on.
    @patch.dict(os.environ, {"AWS_LAMBDA_FUNCTION_NAME": "helios-api"})
    @patch("backend.memory.outcome_jobs.list_connected_broker_user_ids", return_value=["a", "b"])
    def test_outcome_dispatch_is_not_filtered(self, list_user_ids):
        from backend.memory import outcome_jobs

        lambda_client = Mock()
        lambda_client.invoke.return_value = {"StatusCode": 202}
        with patch.dict("sys.modules", {"boto3": SimpleNamespace(client=Mock(return_value=lambda_client))}):
            outcome_jobs.dispatch_scheduled_outcome_observations()

        self.assertEqual(list_user_ids.call_args.kwargs, {})
        self.assertEqual(lambda_client.invoke.call_count, 2)


if __name__ == "__main__":
    unittest.main()
