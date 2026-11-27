from openai_moderation_client import call_openai_moderation


result = call_openai_moderation(
    "Hello, this is a normal test message."
)

print(result)