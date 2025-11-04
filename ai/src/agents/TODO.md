# TODO: Update HRChat Agent Structure

## Add Missing Files and Directories
- [ ] Create hrchat/graph/nodes/__init__.py
- [ ] Create hrchat/graph/nodes/classify.py: # decide: faq | policy | personal | unknown
- [ ] Create hrchat/graph/nodes/retrieve.py: # fetch KB snippets (SharePoint/handbook)
- [ ] Create hrchat/graph/nodes/postprocess.py: # redaction + enterprise formatting + confidence
- [ ] Create hrchat/services/__init__.py
- [ ] Create hrchat/services/hris.py: # (later) balances/requests
- [ ] Create hrchat/data/samples/ (directory)
- [ ] Create hrchat/data/embeddings/ (directory)
- [ ] Create hrchat/tests/__init__.py
- [ ] Create hrchat/tests/unit/test_nodes.py
- [ ] Create hrchat/tests/unit/test_tools.py
- [ ] Create hrchat/tests/unit/test_services.py
- [ ] Create hrchat/tests/integration/test_graph.py
- [ ] Create hrchat/tests/integration/test_api.py

## Rename Existing Files
- [ ] Rename hrchat/tools/faq_lookup.py to hrchat/tools/employee_lookup.py
- [ ] Rename hrchat/tools/kb_search.py to hrchat/tools/policy_search.py

## Add New Tools
- [ ] Create hrchat/tools/payslip_fetch.py: # fetch employee payslips
- [ ] Create hrchat/tools/contract_fetch.py: # fetch employee contracts
- [ ] Create hrchat/tools/crm_logger.py: # log interactions to CRM

## Verification
- [ ] Verify updated structure with list_files recursive
- [ ] Commit changes to hragent branch
