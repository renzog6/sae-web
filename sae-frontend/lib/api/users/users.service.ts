// filepath: sae-frontend/lib/api/users/users.service.ts
import { BaseApiService } from "@/lib/api/base-api.service";
import { ApiClient } from "@/lib/api/apiClient";
import {
  User,
  CreateUserDto,
  UpdateUserDto,
  MyCompanies,
  UserCompanies,
} from "@/lib/types/domain/user";
import { createApiHooks } from "@/lib/hooks/createApiHooks";

class UsersServiceClass extends BaseApiService<
  User,
  CreateUserDto,
  UpdateUserDto
> {
  protected basePath = "/users";

  async getMyCompanies(): Promise<MyCompanies> {
    const res = await ApiClient.get<{ data: MyCompanies }>(
      `${this.basePath}/me/companies`
    );
    return res.data;
  }

  async setActiveCompany(companyId: number | null): Promise<MyCompanies> {
    const res = await ApiClient.put<{ data: MyCompanies }>(
      `${this.basePath}/me/active-company`,
      { companyId }
    );
    return res.data;
  }

  async getUserCompanies(userId: number): Promise<UserCompanies> {
    const res = await ApiClient.get<{ data: UserCompanies }>(
      `${this.basePath}/${userId}/companies`
    );
    return res.data;
  }

  async setUserCompanies(
    userId: number,
    companyIds: number[]
  ): Promise<UserCompanies> {
    const res = await ApiClient.put<{ data: UserCompanies }>(
      `${this.basePath}/${userId}/companies`,
      { companyIds }
    );
    return res.data;
  }
}

export const UsersService = new UsersServiceClass();

// Export hooks for consistent usage
export const {
  useGetAll: useUsers,
  useGetById: useUserById,
  useCreate: useCreateUser,
  useUpdate: useUpdateUser,
  useDelete: useDeleteUser,
} = createApiHooks(UsersService, "users");
