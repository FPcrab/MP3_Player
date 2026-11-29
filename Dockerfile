FROM php:8.3-fpm-alpine

ARG PHP_MEMORY_LIMIT=256M
ARG MAX_UPLOAD_SIZE=500M

RUN docker-php-ext-install opcache \
    && { \
      echo "memory_limit=${PHP_MEMORY_LIMIT}"; \
      echo "upload_max_filesize=${MAX_UPLOAD_SIZE}"; \
      echo "post_max_size=${MAX_UPLOAD_SIZE}"; \
      echo "max_execution_time=300"; \
      echo "max_input_time=300"; \
      echo "file_uploads=On"; \
      echo "session.cookie_httponly=1"; \
      echo "session.cookie_samesite=Lax"; \
    } > /usr/local/etc/php/conf.d/app.ini \
    && mkdir -p /var/www/music \
    && chown -R www-data:www-data /var/www/music

WORKDIR /var/www/html
