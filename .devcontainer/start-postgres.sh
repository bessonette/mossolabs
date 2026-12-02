#!/bin/bash
# postStartCommand: start the container's local PostgreSQL and make sure the
# role and databases the project expects exist. Idempotent; never fails the
# container start (Postgres is only needed for `composer test:pgsql`).
#
#   user/password  postgres / postgres   (TCP on 127.0.0.1:5432)
#   databases      mossolabs_dev, mossolabs_test
set -u
cd /tmp

if ! sudo service postgresql start >/dev/null; then
  echo "start-postgres: postgresql failed to start (sudo service postgresql status)" >&2
  exit 0
fi

for _ in $(seq 1 30); do
  pg_isready -q -h 127.0.0.1 && break
  sleep 1
done
if ! pg_isready -q -h 127.0.0.1; then
  echo "start-postgres: postgresql is not accepting connections" >&2
  exit 0
fi

sudo runuser -u postgres -- psql -qXc "ALTER USER postgres PASSWORD 'postgres'" >/dev/null
for db in mossolabs_dev mossolabs_test; do
  if [ "$(sudo runuser -u postgres -- psql -qXtAc "SELECT 1 FROM pg_database WHERE datname = '$db'")" != "1" ]; then
    sudo runuser -u postgres -- createdb "$db" && echo "start-postgres: created database $db"
  fi
done
echo "start-postgres: postgresql up on 127.0.0.1:5432 (postgres/postgres; mossolabs_dev, mossolabs_test)"
