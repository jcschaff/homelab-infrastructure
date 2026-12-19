-- Create separate databases for each service
CREATE DATABASE langfuse;
CREATE DATABASE litellm;

-- Enable pgvector in the main ailab database (for future RAG workloads)
CREATE EXTENSION IF NOT EXISTS vector;
