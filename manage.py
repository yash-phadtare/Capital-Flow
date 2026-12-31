import os
import sys

sys.dont_write_bytecode = True
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "settings")

if __name__ == "__main__":
    if sys.argv[1:] == ["serve"]:
        from django.core.wsgi import get_wsgi_application
        from waitress import serve
        serve(get_wsgi_application(), host="127.0.0.1", port=8000)
    else:
        from django.core.management import execute_from_command_line
        execute_from_command_line(sys.argv)
