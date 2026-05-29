// src/db/dao.ts
import { createClient } from '@supabase/supabase-js'

export class MonsterBrainDAO {
  private supabase

  constructor() {
    this.supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
  }

  /* ============================
     USERS
  ============================ */

  async createUser(email: string) {
    return this.supabase
      .from('users')
      .insert({ email })
      .select()
      .single()
  }

  async getUserByEmail(email: string) {
    return this.supabase
      .from('users')
      .select('*')
      .eq('email', email)
      .single()
  }

  /* ============================
     PROJECTS
  ============================ */

  async createProject(name: string, description?: string) {
    return this.supabase
      .from('projects')
      .insert({ name, description })
      .select()
      .single()
  }

  async getProjectByName(name: string) {
    return this.supabase
      .from('projects')
      .select('*')
      .eq('name', name)
      .single()
  }

  async listProjects() {
    return this.supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false })
  }

  /* ============================
     OVERSEER INSTANCES
  ============================ */

  async createOverseerInstance(project_id: string) {
    return this.supabase
      .from('overseer_instances')
      .insert({ project_id })
      .select()
      .single()
  }

  async getOverseerStatus(project_id: string) {
    return this.supabase
      .from('overseer_instances')
      .select('*')
      .eq('project_id', project_id)
      .single()
  }

  /* ============================
     KEEPERS
  ============================ */

  async listKeepers() {
    return this.supabase
      .from('keepers')
      .select('*')
      .order('name', { ascending: true })
  }

  /* ============================
     MACROSS COMMANDS
  ============================ */

  async createMacross(code: string, keeper: string, description: string, 
payload: any) {
    return this.supabase
      .from('macross')
      .insert({ code, keeper, description, payload })
      .select()
      .single()
  }

  async getMacrossByCode(code: string) {
    return this.supabase
      .from('macross')
      .select('*')
      .eq('code', code)
      .single()
  }

  /* ============================
     MEMORY ENGINE
  ============================ */

  async saveMemory(project_id: string, key: string, value: any) {
    return this.supabase.rpc('save_memory', {
      pid: project_id,
      k: key,
      v: value
    })
  }

  async getMemory(project_id: string, key: string) {
    return this.supabase
      .from('memory')
      .select('*')
      .eq('project_id', project_id)
      .eq('key', key)
      .single()
  }

  /* ============================
     TASKS
  ============================ */

  async createTask(project_id: string, assigned_to: string, type: string, 
payload: any) {
    return this.supabase
      .from('tasks')
      .insert({ project_id, assigned_to, type, payload })
      .select()
      .single()
  }

  async listTasks(project_id: string) {
    return this.supabase
      .from('tasks')
      .select('*')
      .eq('project_id', project_id)
      .order('created_at', { ascending: false })
  }

  /* ============================
     LOGS
  ============================ */

  async addLog(source: string, project_id: string | null, message: string, 
data: any) {
    return this.supabase.rpc('add_log', {
      source,
      project: project_id,
      msg: message,
      data
    })
  }

  async listLogs(project_id: string) {
    return this.supabase
      .from('logs')
      .select('*')
      .eq('project_id', project_id)
      .order('created_at', { ascending: false })
  }

  /* ============================
     ROUTING
  ============================ */

  async getRoute(trigger: string) {
    return this.supabase
      .from('routing')
      .select('*')
      .eq('trigger', trigger)
      .single()
  }
}

