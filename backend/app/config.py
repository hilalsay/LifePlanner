from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://lifeplanner:lifeplanner123@localhost:5432/life_planner"
    gemini_api_key: str = ""
    google_books_api_key: str = ""

    # AI provider for the assistant chat: "gemini" or "ollama"
    ai_provider: str = "gemini"
    # Ollama (local/self-hosted LLM)
    ollama_base_url: str = ""
    ollama_model: str = "qwen2.5:3b"
    ollama_host_header: str = "127.0.0.1"  # Ollama's DNS-rebind guard expects a localhost Host

    # External OpenAI-compatible LLM API (e.g. NVIDIA NIM / EVREN), only for users with is_admin
    external_ai_base_url: str = ""
    external_ai_api_key: str = ""
    external_ai_model: str = ""

    # JWT
    jwt_secret_key: str = "CHANGE_ME_USE_openssl_rand_-hex_32_IN_PRODUCTION"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7
    # Cookies
    cookie_secure: bool = False  # set True in production (HTTPS)
    # Session (for OAuth state)
    session_secret_key: str = "CHANGE_ME_SESSION_SECRET"
    # OAuth
    google_client_id: str = ""
    google_client_secret: str = ""
    github_client_id: str = ""
    github_client_secret: str = ""
    environment: str = "development"
    # Outgoing email (sign-up verification). Port 465 = implicit TLS, else STARTTLS.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""  # e.g. "Life Planner <no-reply@example.com>"
    email_verify_expire_hours: int = 24
    # URLs
    frontend_url: str = "http://localhost:5173"
    backend_url: str = "http://localhost:8000"


settings = Settings()
