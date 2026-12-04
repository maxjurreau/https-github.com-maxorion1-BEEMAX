-- Record administrative metadata changes in the same transaction as the update.
CREATE TRIGGER icv_registry_metadata_audit
AFTER UPDATE OF name,role,domain,supervisor,description,permissions,memory_scopes,tool_access ON icv_registry
WHEN OLD.name IS NOT NEW.name OR OLD.role IS NOT NEW.role OR OLD.domain IS NOT NEW.domain OR
     OLD.supervisor IS NOT NEW.supervisor OR OLD.description IS NOT NEW.description OR
     OLD.permissions IS NOT NEW.permissions OR OLD.memory_scopes IS NOT NEW.memory_scopes OR OLD.tool_access IS NOT NEW.tool_access
BEGIN
  INSERT INTO security_audit(id,event_type,actor,role,resource,details,created_at)
  VALUES(lower(hex(randomblob(16))),'icv_registry_update',NEW.updated_by,'Governor',NEW.id,
    json_object('nameChanged',OLD.name IS NOT NEW.name,'roleChanged',OLD.role IS NOT NEW.role,
      'domainChanged',OLD.domain IS NOT NEW.domain,'supervisorChanged',OLD.supervisor IS NOT NEW.supervisor,
      'descriptionChanged',OLD.description IS NOT NEW.description,'permissionsChanged',OLD.permissions IS NOT NEW.permissions,
      'memoryScopesChanged',OLD.memory_scopes IS NOT NEW.memory_scopes,'toolAccessChanged',OLD.tool_access IS NOT NEW.tool_access),
    NEW.updated_at);
END;
