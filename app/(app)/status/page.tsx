'use client'
import {useEffect} from 'react'
import { useRouter } from '@/app/lib/nav'
export default function TaskPlatform(){const router=useRouter();useEffect(()=>router.replace('/nodes'),[router]);return null}
