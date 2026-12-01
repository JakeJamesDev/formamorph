"""GPU guard tests. Run with the kit's venv: python -m unittest testing/coref/test_gpu_guard.py"""
import json
import os
import sys
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import gpu_refusal, loaded_llms  # noqa: E402

# Response shapes from the Ollama API docs (GET /api/ps) and LM Studio REST docs (GET /api/v1/models).
OLLAMA_PS = {'models': [{'name': 'mistral:latest', 'model': 'mistral:latest', 'size_vram': 5137025024}]}
LM_STUDIO_MODELS = {'models': [
    {'type': 'llm', 'key': 'cydonia-24b-v4.3@q4_k_m', 'loaded_instances': [{'id': 'cydonia-24b-v4.3@q4_k_m', 'config': {}}]},
    {'type': 'llm', 'key': 'qwen3-8b', 'loaded_instances': []},
]}


class Server:
    """A local HTTP server answering every GET with one JSON body."""

    def __init__(self, body):
        payload = json.dumps(body).encode()

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(payload)

            def log_message(self, *args):
                pass

        self.httpd = HTTPServer(('127.0.0.1', 0), Handler)
        self.url = f'http://127.0.0.1:{self.httpd.server_port}/'
        threading.Thread(target=self.httpd.serve_forever, kwargs={'poll_interval': 0.05}, daemon=True).start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class LoadedLlms(unittest.TestCase):
    def serve(self, body):
        server = Server(body)
        self.addCleanup(server.close)
        return server.url

    def test_lists_every_model_ollama_holds_loaded(self):
        self.assertEqual(loaded_llms({'Ollama': self.serve(OLLAMA_PS)}), ['Ollama: mistral:latest'])

    def test_lists_only_the_lm_studio_models_with_a_loaded_instance(self):
        self.assertEqual(loaded_llms({'LM Studio': self.serve(LM_STUDIO_MODELS)}),
                         ['LM Studio: cydonia-24b-v4.3@q4_k_m'])

    def test_a_server_with_nothing_loaded_lists_nothing(self):
        self.assertEqual(loaded_llms({'Ollama': self.serve({'models': []})}), [])

    def test_a_server_that_does_not_answer_lists_nothing(self):
        server = Server({})
        url = server.url
        server.close()
        self.assertEqual(loaded_llms({'Ollama': url}), [])


class GpuRefusal(unittest.TestCase):
    def test_starts_when_memory_fits_and_no_local_model_is_loaded(self):
        self.assertIsNone(gpu_refusal(8000, 17000, []))

    def test_refuses_a_loaded_local_model_even_when_memory_fits(self):
        self.assertIn('Ollama: mistral:latest', gpu_refusal(8000, 17000, ['Ollama: mistral:latest']))

    def test_refuses_when_free_memory_is_below_the_need(self):
        self.assertIn('7999 MiB free', gpu_refusal(8000, 7999, []))

    def test_starts_at_exactly_the_need(self):
        self.assertIsNone(gpu_refusal(8000, 8000, []))


if __name__ == '__main__':
    unittest.main()
