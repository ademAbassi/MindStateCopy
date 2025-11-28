// src/auth/auth.service.ts
import {
    Injectable,
    UnauthorizedException,
    ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
//import { UsersService } from '../users/users.service';
import { Role } from './roles.enum';

// Adjust these to your actual DTOs
export interface RegisterDto {
    username: string;
    password: string;
    roles?: Role[]; // optional, default USER
}

export interface LoginDto {
    username: string;
    password: string;
}

// Shape of what we store / return as "user" internally
export interface UserEntity {
    id: number | string;
    username: string;
    password: string; // hashed password in DB
    roles: Role[];
}

@Injectable()
export class AuthService {
    private readonly saltRounds = 10;

    constructor(
        //private readonly usersService: UsersService,
        private readonly jwtService: JwtService,
    ) {}

    /**
     * Optionally: validate token payload & return user
     * (can be used in custom guards or resolvers)
     */
    async getUserFromToken(token: string): Promise<UserEntity | null> {
        try {
            const decoded: any = this.jwtService.verify(token);
            //const user = await this.usersService.findByUsername(decoded.username);
            return null; // || user
        } catch (e) {
            return null;
        }
    }

    /**
     * Validate user credentials (used by local strategy or manual login)
     *
    async validateUser(username: string, pass: string): Promise<UserEntity> {
        const user = await this.usersService.findByUsername(username);

        if (!user) {
            throw new UnauthorizedException('Invalid credentials');
        }

        const passwordMatches = await bcrypt.compare(pass, user.password);
        if (!passwordMatches) {
            throw new UnauthorizedException('Invalid credentials');
        }

        return user;
    }

    /**
     * Register a new user
     *
    async register(dto: RegisterDto) {
        const existing = await this.usersService.findByUsername(dto.username);
        if (existing) {
            throw new ConflictException('Username already exists');
        }

        const hashedPassword = await bcrypt.hash(dto.password, this.saltRounds);

        const userToCreate: Partial<UserEntity> = {
            username: dto.username,
            password: hashedPassword,
            roles: dto.roles && dto.roles.length > 0 ? dto.roles : [Role.USER],
        };

        const newUser = await this.usersService.create(userToCreate);

        return {
            id: newUser.id,
            username: newUser.username,
            roles: newUser.roles,
        };
    }

    /**
     * Login and generate JWT
     *
    async login(dto: LoginDto) {
        const user = await this.validateUser(dto.username, dto.password);

        const payload = {
            username: user.username,
            sub: user.id,
            roles: user.roles,
        };

        return {
            access_token: this.jwtService.sign(payload),
            user: {
                id: user.id,
                username: user.username,
                roles: user.roles,
            },
        };
    }
        */
}


/*
{
  "id": 1,
  "username": "admin",
  "roles": ["ADMIN"]
}
 */