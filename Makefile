PYTHON ?= python3
STANDARD := skills/cuelabs-engineering-standards/scripts/cuelabs_standard.py
REPO ?= .
ARGS ?=

.DEFAULT_GOAL := help
.PHONY: help validate unit-test publish-dry-run verify init audit plan apply baseline-verify

help: ## List the targets
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z_-]+:.*## / {printf "  %-16s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

validate: ## Validate skill structure, links, metadata, line limits and eval coverage
	$(PYTHON) scripts/validate_catalog.py

unit-test: ## Run the unit tests
	$(PYTHON) -m unittest discover -s tests -v

publish-dry-run: ## Run GitHub's Agent Skills checks without publishing
	gh skill publish --dry-run

verify: validate unit-test publish-dry-run ## Run every check before a pull request

init: ## Start a product: make init REPO=<path> ARGS="--name acme --surface web=planned"
	$(PYTHON) $(STANDARD) init --repo $(REPO) $(ARGS)

audit: ## Report a repository's conformance: make audit REPO=<path>
	$(PYTHON) $(STANDARD) audit --repo $(REPO) $(ARGS)

plan: ## Show the files the profile would add: make plan REPO=<path>
	$(PYTHON) $(STANDARD) plan --repo $(REPO) $(ARGS)

apply: ## Copy missing profile-managed files: make apply REPO=<path>
	$(PYTHON) $(STANDARD) apply --repo $(REPO) $(ARGS)

baseline-verify: ## Check a repository meets the baseline: make baseline-verify REPO=<path>
	$(PYTHON) $(STANDARD) verify --repo $(REPO) $(ARGS)
