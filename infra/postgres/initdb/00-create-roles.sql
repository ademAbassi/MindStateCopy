-- Create users (change passwords!)
DO
$$
BEGIN
   IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'keycloak') THEN
      CREATE USER keycloak WITH LOGIN PASSWORD 'keycloak_password';
END IF;

   IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'mindstate') THEN
      CREATE USER mindstate WITH LOGIN PASSWORD 'mindstate_password';
END IF;
END
$$;
