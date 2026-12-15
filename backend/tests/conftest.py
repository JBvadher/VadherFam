import os

os.environ.setdefault("AWS_DEFAULT_REGION", "ap-south-1")
os.environ.setdefault("AWS_ACCESS_KEY_ID", "testing")
os.environ.setdefault("AWS_SECRET_ACCESS_KEY", "testing")
os.environ["SMS_DRY_RUN"] = "true"
os.environ["DIRECTORY_TABLE"] = "TestDirectory"
os.environ["APP_TABLE"] = "TestApp"
os.environ["GEOCODE"] = "off"
