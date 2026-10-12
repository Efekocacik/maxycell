# Yerel WooCommerce test ortamı

```yaml
# docker-compose.yml
services:
  db:
    image: mariadb:11
    environment: { MARIADB_DATABASE: wordpress, MARIADB_USER: wordpress, MARIADB_PASSWORD: wordpress, MARIADB_ROOT_PASSWORD: root }
    healthcheck: { test: ["CMD", "healthcheck.sh", "--connect", "--innodb_initialized"], interval: 5s, retries: 20 }
  wordpress:
    image: wordpress:php8.3-apache
    depends_on: { db: { condition: service_healthy } }
    ports: ["8089:80"]
    environment: { WORDPRESS_DB_HOST: db, WORDPRESS_DB_USER: wordpress, WORDPRESS_DB_PASSWORD: wordpress, WORDPRESS_DB_NAME: wordpress }
    volumes: [wp:/var/www/html]
  cli:
    image: wordpress:cli-php8.3
    depends_on: [wordpress]
    user: "33:33"
    environment: { WORDPRESS_DB_HOST: db, WORDPRESS_DB_USER: wordpress, WORDPRESS_DB_PASSWORD: wordpress, WORDPRESS_DB_NAME: wordpress }
    volumes: [wp:/var/www/html]
    entrypoint: ["sleep", "infinity"]
volumes: { wp: {} }
```

```bash
docker compose up -d
W() { docker compose exec -T cli wp "$@"; }
W core install --url=http://localhost:8089 --title="Maxycell Test" --admin_user=admin --admin_password=<şifre> --admin_email=admin@example.test --skip-email
W plugin install woocommerce --activate
W option update woocommerce_currency TRY
W option update woocommerce_cod_settings '{"enabled":"yes","title":"Kapıda Ödeme"}' --format=json
W option update woocommerce_bacs_settings '{"enabled":"yes","title":"Havale / EFT"}' --format=json
# HTTP üzerinde WooCommerce anahtarları çalışmaz; yerelde WordPress "uygulama şifresi" kullanın:
W config set WP_ENVIRONMENT_TYPE local --type=constant
W user application-password create admin maxycell-local --porcelain   # → WOO_CONSUMER_SECRET, kullanıcı adı → WOO_CONSUMER_KEY
```

Görsellerin host makineden çekilebilmesi için `wp-content/mu-plugins/local-http.php`:

```php
<?php
add_filter("http_request_host_is_external", "__return_true");
add_filter("http_request_args", function ($a) { $a["reject_unsafe_urls"] = false; return $a; });
```

Ardından `NEXT_PUBLIC_SITE_URL=http://host.docker.internal:3000 node scripts/sync-woocommerce.mjs`.
