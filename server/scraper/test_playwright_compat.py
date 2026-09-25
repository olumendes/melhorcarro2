import json
import os
import unittest
from unittest.mock import patch

import playwright_compat as compat


class UserAgentRotationTests(unittest.TestCase):
    def test_rotates_once_per_browser_session(self):
        agents = ["Mozilla/5.0 Agent-A", "Mozilla/5.0 Agent-B"]
        with patch.dict(os.environ, {"SCRAPER_USER_AGENTS": json.dumps(agents)}), \
                patch.object(compat, "_user_agent_offset", 0), \
                patch.object(compat, "_user_agent_count", 0):
            self.assertEqual([compat.next_user_agent("140.0.7339.0") for _ in range(3)],
                             [agents[0], agents[1], agents[0]])

    def test_default_agents_match_installed_browser_version(self):
        with patch.dict(os.environ, {}, clear=True):
            agents = compat._default_user_agents("140.0.7339.0")
        self.assertEqual(len(agents), 2)
        self.assertIn("Chrome/140.0.0.0", agents[0])
        self.assertIn("Chrome/140.0.7339.0", agents[1])

    def test_rejects_invalid_custom_pool(self):
        with patch.dict(os.environ, {"SCRAPER_USER_AGENTS": '["same", "same"]'}):
            with self.assertRaises(ValueError):
                compat._user_agent_pool("140.0.7339.0")


if __name__ == "__main__":
    unittest.main()
