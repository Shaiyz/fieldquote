from alembic import context
from sqlalchemy import engine_from_config, pool

from app import config as app_config

cfg = context.config
cfg.set_main_option("sqlalchemy.url", app_config.DATABASE_URL)


def run():
    connectable = engine_from_config(cfg.get_section(cfg.config_ini_section, {}), prefix="sqlalchemy.", poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=None)
        with context.begin_transaction():
            context.run_migrations()


run()
